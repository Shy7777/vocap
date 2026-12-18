// Pure TypeScript FSRS-5 (Free Spaced Repetition Scheduler) implementation — zero external dependencies.
// Uses the public MIT-licensed FSRS-5 default 19-parameter model (open-spaced-repetition).
import type {
  FsrsCardState,
  FsrsMarkPreview,
  FsrsPreviewMap,
  FsrsState,
  LearnedRecord,
  WordMark
} from './types'

export const FSRS_DEFAULT_RETENTION = 0.9
export const FSRS_MIN_RETENTION = 0.75
export const FSRS_MAX_RETENTION = 0.97
export const FSRS_MAX_INTERVAL_DAYS = 36500
export const FSRS_MASTERED_STABILITY_DAYS = 60

// Official FSRS-5 default weights (w0..w18)
const W = [
  0.40255,
  1.18385,
  3.173,
  15.69105, // w0..w3: initial stability S0(Again..Easy)
  7.1949,
  0.5345,
  1.4604,
  0.0046, // w4..w7: initial difficulty & mean reversion
  1.54575,
  0.1192,
  1.01925, // w8..w10: recall stability growth
  1.9395,
  0.11,
  0.29605,
  2.2698, // w11..w14: lapse (forget) stability
  0.2315,
  2.9898, // w15..w16: Hard penalty & Easy bonus
  0.51655,
  0.6621 // w17..w18: short-term (same-day) stability
] as const

const DECAY = -0.5
const FACTOR = 19 / 81 // Guarantees R(S, S) === 0.90
const MS_PER_DAY = 86_400_000

type Rating = 1 | 2 | 3 | 4 // 1=Again, 2=Hard, 3=Good, 4=Easy

export const MARK_TO_RATING: Record<WordMark, Rating> = {
  unknown: 1,
  fuzzy: 2,
  familiar: 3,
  known: 4
}

export interface FsrsScheduleOutcome {
  card: FsrsCardState
  intervalDays: number // 0 means intra-session re-drill / consolidation
  requeueGap: number // 0 means graduated out of today's queue; >0 means re-insert N words ahead
  label: string
  graduated: boolean
  dueYmd: string
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}

export function normalizeRetention(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return FSRS_DEFAULT_RETENTION
  return clamp(Math.round(raw * 100) / 100, FSRS_MIN_RETENTION, FSRS_MAX_RETENTION)
}

export function formatLocalYmd(ts: number): string {
  const d = new Date(ts)
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
}

export function startOfLocalDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function endOfLocalDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(23, 59, 59, 999)
  return d.getTime()
}

export function addLocalDaysStart(now: number, days: number): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

function calendarDaysBetween(fromTs: number, toTs: number): number {
  if (!fromTs || toTs <= fromTs) return 0
  return Math.max(0, Math.round((startOfLocalDay(toTs) - startOfLocalDay(fromTs)) / MS_PER_DAY))
}

export function fsrsRetrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0
  if (elapsedDays <= 0) return 1
  return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY)
}

function intervalForStability(stability: number, desiredRetention: number): number {
  const r = normalizeRetention(desiredRetention)
  const raw = (stability / FACTOR) * (Math.pow(r, 1 / DECAY) - 1)
  return clamp(Math.round(raw), 1, FSRS_MAX_INTERVAL_DAYS)
}

function initStability(rating: Rating): number {
  return Math.max(0.1, W[rating - 1])
}

function initDifficulty(rating: Rating): number {
  return clamp(W[4] - Math.exp(W[5] * (rating - 1)) + 1, 1, 10)
}

function nextDifficulty(d: number, rating: Rating): number {
  const deltaD = -W[6] * (rating - 3)
  const damped = d + (deltaD * (10 - d)) / 9
  const d0Easy = initDifficulty(4)
  return clamp(W[7] * d0Easy + (1 - W[7]) * damped, 1, 10)
}

function shortTermStability(s: number, rating: Rating): number {
  return Math.max(0.1, s * Math.exp(W[17] * (rating - 3 + W[18])))
}

function recallStability(d: number, s: number, r: number, rating: 2 | 3 | 4): number {
  const hardPenalty = rating === 2 ? W[15] : 1
  const easyBonus = rating === 4 ? W[16] : 1
  const factor =
    Math.exp(W[8]) *
      (11 - d) *
      Math.pow(s, -W[9]) *
      (Math.exp((1 - r) * W[10]) - 1) *
      hardPenalty *
      easyBonus +
    1
  return Math.max(0.1, s * factor)
}

function forgetStability(d: number, s: number, r: number): number {
  const next =
    W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14])
  return clamp(next, 0.1, s)
}

export function createNewFsrsCard(): FsrsCardState {
  return {
    state: 0,
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    dueAt: 0,
    lastReviewAt: 0
  }
}

export function formatFsrsInterval(
  days: number,
  mode: 'retrain' | 'consolidate' | 'days' = 'days'
): string {
  if (mode === 'retrain') return '重练'
  if (mode === 'consolidate') return '巩固'
  if (days <= 0) return '今天'
  if (days < 30) return `${days}天`
  if (days < 365) {
    const months = days / 30
    return months >= 10 ? `${Math.round(months)}月` : `${Number(months.toFixed(1))}月`
  }
  const years = days / 365
  return `${Number(years.toFixed(1))}年`
}

interface RawTransition {
  state: FsrsState
  stability: number
  difficulty: number
  lapses: number
  rawDays: number
  graduated: boolean
  requeueGap: number
}

function computeRawTransition(
  prev: FsrsCardState,
  rating: Rating,
  retention: number,
  now: number
): RawTransition {
  const isNew = prev.state === 0 || prev.stability <= 0

  if (isNew) {
    const s = initStability(rating)
    const d = initDifficulty(rating)
    if (rating === 1) {
      return {
        state: 1,
        stability: s,
        difficulty: d,
        lapses: prev.lapses,
        rawDays: 0,
        graduated: false,
        requeueGap: 3
      }
    }
    if (rating === 2) {
      return {
        state: 1,
        stability: s,
        difficulty: d,
        lapses: prev.lapses,
        rawDays: 0,
        graduated: false,
        requeueGap: 6
      }
    }
    return {
      state: 2,
      stability: s,
      difficulty: d,
      lapses: prev.lapses,
      rawDays: intervalForStability(s, retention),
      graduated: true,
      requeueGap: 0
    }
  }

  const calDays = calendarDaysBetween(prev.lastReviewAt, now)
  const actualDays = prev.lastReviewAt > 0 ? Math.max(0, (now - prev.lastReviewAt) / MS_PER_DAY) : 0
  const sameDay = calDays < 1
  const elapsedDays = sameDay ? actualDays : Math.max(calDays, actualDays)
  const dNext = nextDifficulty(prev.difficulty > 0 ? prev.difficulty : 5, rating)

  // Learning or Relearning card
  if (prev.state === 1 || prev.state === 3) {
    const sNext = sameDay
      ? shortTermStability(prev.stability, rating)
      : rating === 1
        ? forgetStability(
            prev.difficulty || 5,
            prev.stability,
            fsrsRetrievability(elapsedDays, prev.stability)
          )
        : recallStability(
            prev.difficulty || 5,
            prev.stability,
            fsrsRetrievability(elapsedDays, prev.stability),
            rating
          )

    if (rating === 1) {
      return {
        state: prev.state,
        stability: sNext,
        difficulty: dNext,
        lapses: prev.lapses,
        rawDays: 0,
        graduated: false,
        requeueGap: 3
      }
    }
    if (rating === 2) {
      return {
        state: prev.state,
        stability: sNext,
        difficulty: dNext,
        lapses: prev.lapses,
        rawDays: 0,
        graduated: false,
        requeueGap: 6
      }
    }
    return {
      state: 2,
      stability: sNext,
      difficulty: dNext,
      lapses: prev.lapses,
      rawDays: intervalForStability(sNext, retention),
      graduated: true,
      requeueGap: 0
    }
  }

  // Review card (state === 2)
  const r = fsrsRetrievability(elapsedDays, prev.stability)
  if (rating === 1) {
    const sForget = sameDay
      ? Math.min(prev.stability, shortTermStability(prev.stability, 1))
      : forgetStability(prev.difficulty || 5, prev.stability, r)
    return {
      state: 3, // Relearning
      stability: sForget,
      difficulty: dNext,
      lapses: prev.lapses + 1,
      rawDays: 0,
      graduated: false,
      requeueGap: 3
    }
  }

  const sRecall = sameDay
    ? shortTermStability(prev.stability, rating)
    : recallStability(prev.difficulty || 5, prev.stability, r, rating)
  return {
    state: 2,
    stability: sRecall,
    difficulty: dNext,
    lapses: prev.lapses,
    rawDays: intervalForStability(sRecall, retention),
    graduated: true,
    requeueGap: 0
  }
}

// Compute all 4 mark outcomes simultaneously so button intervals stay strictly monotonic & consistent.
export function scheduleAllFsrs(
  prevCard: FsrsCardState | null | undefined,
  desiredRetention = FSRS_DEFAULT_RETENTION,
  now = Date.now()
): Record<WordMark, FsrsScheduleOutcome> {
  const prev = prevCard ?? createNewFsrsCard()
  const retention = normalizeRetention(desiredRetention)

  const tAgain = computeRawTransition(prev, 1, retention, now)
  const tHard = computeRawTransition(prev, 2, retention, now)
  const tGood = computeRawTransition(prev, 3, retention, now)
  const tEasy = computeRawTransition(prev, 4, retention, now)

  // Enforce clean monotonicity across graduated options
  const hardDays = tHard.graduated ? Math.max(1, tHard.rawDays) : 0
  let goodDays = Math.max(1, tGood.rawDays)
  let easyDays = Math.max(goodDays + 1, tEasy.rawDays)

  if (tHard.graduated) {
    if (hardDays >= goodDays) {
      goodDays = hardDays + 1
    }
    if (easyDays <= goodDays) {
      easyDays = goodDays + 1
    }
  }

  const buildOutcome = (
    t: RawTransition,
    days: number,
    mode: 'retrain' | 'consolidate' | 'days'
  ): FsrsScheduleOutcome => {
    const dueAt = t.graduated
      ? addLocalDaysStart(now, days)
      : now + (t.requeueGap <= 3 ? 2 : 10) * 60_000
    const dueYmd = formatLocalYmd(dueAt)
    return {
      card: {
        state: t.state,
        stability: round2(t.stability),
        difficulty: round2(t.difficulty),
        reps: prev.reps + 1,
        lapses: t.lapses,
        dueAt,
        lastReviewAt: now
      },
      intervalDays: days,
      requeueGap: t.requeueGap,
      label: formatFsrsInterval(days, mode),
      graduated: t.graduated,
      dueYmd
    }
  }

  return {
    unknown: buildOutcome(tAgain, 0, 'retrain'),
    fuzzy: buildOutcome(tHard, hardDays, tHard.graduated ? 'days' : 'consolidate'),
    familiar: buildOutcome(tGood, goodDays, 'days'),
    known: buildOutcome(tEasy, easyDays, 'days')
  }
}

export function scheduleFsrs(
  prevCard: FsrsCardState | null | undefined,
  mark: WordMark,
  desiredRetention = FSRS_DEFAULT_RETENTION,
  now = Date.now()
): FsrsScheduleOutcome {
  return scheduleAllFsrs(prevCard, desiredRetention, now)[mark]
}

export function previewFsrsButtons(
  prevCard: FsrsCardState | null | undefined,
  desiredRetention = FSRS_DEFAULT_RETENTION,
  now = Date.now()
): FsrsPreviewMap {
  const all = scheduleAllFsrs(prevCard, desiredRetention, now)
  const toPreview = (o: FsrsScheduleOutcome): FsrsMarkPreview => ({
    days: o.intervalDays,
    label: o.label,
    graduated: o.graduated
  })
  return {
    known: toPreview(all.known),
    familiar: toPreview(all.familiar),
    fuzzy: toPreview(all.fuzzy),
    unknown: toPreview(all.unknown)
  }
}

export function isRecordDueForReview(rec: LearnedRecord | undefined, now = Date.now()): boolean {
  if (!rec) return false
  const eod = endOfLocalDay(now)
  if (rec.fsrs) {
    // New state (0) is not a review; Learning/Relearning (1, 3) and due Review (2) are due today.
    if (rec.fsrs.state === 0) return false
    if (rec.fsrs.state === 1 || rec.fsrs.state === 3) return true
    return rec.fsrs.dueAt > 0 && rec.fsrs.dueAt <= eod
  }
  // Mastered cloud words (st=9 / rd=20990101) are permanently excluded from due review
  if (rec.st === 9 || rec.rd === '20990101') return false
  // Fallback for legacy / cloud rows without FSRS metadata
  if (rec.rd) {
    return rec.rd <= formatLocalYmd(now)
  }
  return false
}

export function isRecordMastered(rec: LearnedRecord | undefined): boolean {
  if (!rec) return false
  if (rec.fsrs) {
    return rec.fsrs.state === 2 && rec.fsrs.stability >= FSRS_MASTERED_STABILITY_DAYS
  }
  return rec.st === 4
}

export interface FsrsBookStats {
  dueCount: number
  learningCount: number
  reviewCount: number
  masteredCount: number
  avgDifficulty: number
}

export function computeFsrsBookStats(
  wordIds: number[],
  learned: Record<string, LearnedRecord>,
  now = Date.now()
): FsrsBookStats {
  let dueCount = 0
  let learningCount = 0
  let reviewCount = 0
  let masteredCount = 0
  let diffSum = 0
  let diffN = 0

  for (const id of wordIds) {
    const rec = learned[String(id)]
    if (!rec) continue
    if (isRecordDueForReview(rec, now)) dueCount += 1
    if (rec.fsrs) {
      if (rec.fsrs.difficulty > 0) {
        diffSum += rec.fsrs.difficulty
        diffN += 1
      }
      if (rec.fsrs.state === 1 || rec.fsrs.state === 3) {
        learningCount += 1
      } else if (rec.fsrs.state === 2) {
        if (rec.fsrs.stability >= FSRS_MASTERED_STABILITY_DAYS) masteredCount += 1
        else reviewCount += 1
      }
    } else if (rec.st === 4) {
      masteredCount += 1
    } else {
      reviewCount += 1
    }
  }

  return {
    dueCount,
    learningCount,
    reviewCount,
    masteredCount,
    avgDifficulty: diffN > 0 ? round2(diffSum / diffN) : 0
  }
}
