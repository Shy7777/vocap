import type { Skin } from './skins'

export interface WordSense {
  p: string
  i: string
}

export interface WordRoot {
  hl: string
  pre: string
  root: string
  suf: string
  mem: string
  ex: string
}

export interface WordSynonym {
  pos: string
  i: string
}

export interface WordFamily {
  w: string
  i: string
}

export interface WordItem {
  id: number
  w: string
  us: string
  uk: string
  senses: WordSense[]
  root: WordRoot | null
  syn: WordSynonym[]
  fam: WordFamily[]
  zpk: string
}

export interface WordExample {
  e: string
  c: string
  b: string
  u: string
  i: string
  tv?: string
}

export interface WordPhrase {
  en: string
  cn: string
  fid: string
}

export interface WordDetail {
  id: number
  us: string
  uk: string
  senses: WordSense[]
  ex: WordExample[]
  phrase: WordPhrase[]
  confuse: string[]
  au?: {
    us?: string
    uk?: string
  }
}

export interface ChapterItem {
  id: number
  name: string
  words: number[]
}

export interface BookMeta {
  book: string
  name: string
  bookId: number
  count: number
  version?: number
  hasNativeChapters?: boolean
}

export interface WordMetaPatch {
  id: number
  us: string
  uk: string
  senses: WordSense[]
}

export type AccentType = 'US' | 'UK'
export type StudyMode = 'browse' | 'recall' | 'quiz'
export type DetailTab = 'senses' | 'ex' | 'phr' | 'root' | 'fam' | 'syn'
export type WordMark = 'known' | 'familiar' | 'fuzzy' | 'unknown'
export type QueueScope = 'daily' | 'favs' | 'all'

export interface DictLookupResult {
  query: string
  word: string
  lemma?: string
  us: string
  uk: string
  senses: WordSense[]
}

export type WalkmanMode = 'basic' | 'advanced' | 'fast'
export type DictationMode = 'pronunciation' | 'meaning'

export interface WalkmanConfig {
  mode: WalkmanMode
  // 基础模式：单词 + 词义
  baseSpell: boolean
  baseSlowWord: boolean
  // 进阶模式：单词 + 例句
  advSpell: boolean
  advSentenceSlow: boolean
  advWordInterpret: boolean
  advExampleZh: boolean
  // 速刷模式：仅单词
  fastPlayCount: 1 | 2 | 3 | 0 // 0 = 无限循环当前词
  fastPlaySpeed: 0.8 | 1 | 1.2 | 1.4
  // 通用
  autoNext: boolean
}

export interface DictationConfig {
  mode: DictationMode
  playCount: 1 | 2 | 3
  intervalSec: 2 | 4 | 6 | 8
  autoNext: boolean
}

export interface Settings {
  settingsVersion?: number
  skin: Skin
  passThrough: boolean
  hoverExpand: boolean
  capsuleOpacity: number
  cardOpacity: number
  interval: number
  accent: AccentType
  exRate: number
  bossKey: string
  contentProtection: boolean
  pauseWhenIdle: boolean
  idleSeconds: number
  autoStart: boolean
  autoHideFullscreen: boolean
  showInDock: boolean
  showExampleImage: boolean
  autoPronounce: boolean
  cloudWriteSync: boolean
  walkman: WalkmanConfig
  dictation: DictationConfig
}

export interface LearnedRecord {
  at: number
  mark: WordMark | 'server'
  rd?: string
  st?: number
}

export interface ProgressState {
  marks: Record<string, WordMark>
  learned: Record<string, LearnedRecord>
  lastSync: string
  favs: Record<string, boolean>
  bookId: number
  bookCode: string
  bookName?: string
  bookVersion?: number
}

export interface SessionPublic {
  uid: string
  phone: string
  nick: string
}

export interface SessionPrivate extends SessionPublic {
  token: string
  secret: string
  udid?: string
  device?: string
  at?: string
}

export interface StudyPlan {
  mainbook_type: number
  mainbook_id: number
  mainbook_chapter_nos: string | null
  mainbook_daily_learn: number
  matebook_id: number
  matebook_daily_learn: number
  newword: number
  studymode: number
}

export interface LearnMetric {
  amount: number
  duration: number
  durationInSec: number
}

export interface CalendarDay {
  date: string
  timestamp: number
  study: number
  sign_in: number
}

export interface DashboardData {
  learn: {
    today: LearnMetric
    total: LearnMetric
  }
  sign_in: {
    total_days: number
    continuous_days: number
  }
  calendar: CalendarDay[]
  fetchedAt?: number
}

export interface OverviewLearnDay {
  date: string
  learnNum: number
  reviewNum: number
}

export interface OverviewDurationDay {
  date: string
  duration: number
}

export interface OverviewData {
  week: {
    learnList: OverviewLearnDay[]
    durationList: OverviewDurationDay[]
    totalDurationNum: number
    currentTimeMillis: number
  }
  month: {
    learnList: OverviewLearnDay[]
    durationList: OverviewDurationDay[]
  }
  fetchedAt: number
}

export interface SignInResult {
  ok: boolean
  rc?: number
  alreadySigned?: boolean
  coin?: number
  totalCoins?: number
  continuousDays?: number
  totalDays?: number
  message?: string
  calendar?: CalendarDay[]
}

export interface StudyPreferences {
  sentence_translation: '0' | '1'
  split_word_when_study: '0' | '1'
  listen_word_choice_quiz: '0' | '1'
  group_word_quantity: string
  auto_pronounce_sent_sentence: '0' | '1'
  choice_quiz_detail: '0' | '1'
  study_mode: string
  assist_memory_tags: string
  split_word_when_spell: '0' | '1'
  review_mode: string
  spelling_quiz_learn: '0' | '1'
  summary_word_quantity: string
  spelling_quiz_review: '0' | '1'
  auto_pronounce_lexis_sentence: '0' | '1'
  spelling_practice: '0' | '1'
  first_review_time: string
  auto_pronounce: '0' | '1'
}

export interface RemoteWordBook {
  id: number
  code: string
  name: string
  desc?: string
  count: number
  cover?: string
  url?: string
  version?: number
  forSale?: number
  purchased?: number
  lvl1TagId?: number
  src?: number
  myTags?: string[]
}

export interface CacheStats {
  audio: number
  words: number
}

export interface AppState {
  settings: Settings
  progress: ProgressState
  session: SessionPublic | null
  plan: StudyPlan | null
  preferences: StudyPreferences
  dashboard: DashboardData | null
  book: BookMeta
  words: WordItem[]
  chapters: ChapterItem[]
  cache: CacheStats
  collapsed?: boolean
  appVersion?: string
}

export interface SyncPullResult {
  plan: {
    ok: boolean
    plan?: StudyPlan | null
    error?: string
  }
  stats: {
    today?: LearnMetric
    total?: LearnMetric
  } | null
  dashboard: DashboardData | null
  progress: ProgressState
}

export interface MarkResult {
  mark: WordMark
  progress: ProgressState
}

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface LexisApi {
  getState: () => Promise<AppState>
  getDetail: (id: number) => Promise<WordDetail | null>
  lookupWord: (word: string) => Promise<DictLookupResult | null>
  getAudio: (id: number, kind: AccentType) => Promise<string | null>
  getAlphabet: (clipKey: string) => Promise<string | null>
  fetchRemoteAudio: (url: string) => Promise<string | null>
  synthesizeTts: (type: 1 | 2, content: string, word: string) => Promise<string | null>
  setCollapsed: (v: boolean) => Promise<void>
  wantMouse: (v: boolean) => Promise<void>
  mark: (id: number, word: string, mark: WordMark) => Promise<MarkResult>
  fav: (id: number, on: boolean) => Promise<boolean>
  saveSettings: (s: Partial<Settings>) => Promise<Settings>
  loginSend: (phone: string) => Promise<{ rc: number; msg: string }>
  loginVerify: (
    phone: string,
    code: string
  ) => Promise<{ ok: boolean; msg?: string; session?: SessionPublic }>
  logout: () => Promise<boolean>
  syncPull: () => Promise<SyncPullResult>
  reportDuration: (
    start?: number,
    end?: number
  ) => Promise<{ ok: boolean; skipped?: boolean; rc?: number; error?: string }>
  resize: (size: { w: number; h: number }) => Promise<void>
  resetPosition: () => Promise<void>
  toggleBoss: () => Promise<void>
  quitApp: () => Promise<void>
  showContextMenu: () => Promise<void>
  openExternal: (url: string) => Promise<void>
  settingsOpen: (v: boolean) => void
  walkmanState: (active: boolean, playing: boolean) => void
  setDragging: (v: boolean) => void
  fitCapsuleWidth: (width: number) => void
  getBounds: () => Promise<WindowBounds | null>
  moveWindow: (pos: { x: number; y: number }) => void
  // Extended v3 capabilities (docs/FRONTEND.md §7)
  getDashboard: () => Promise<{ ok: boolean; data?: DashboardData | null; error?: string }>
  getOverview: (opts?: {
    force?: boolean
  }) => Promise<{ ok: boolean; data?: OverviewData | null; error?: string }>
  exportOverview: () => Promise<{
    ok: boolean
    canceled?: boolean
    path?: string
    error?: string
  }>
  signIn: () => Promise<SignInResult>
  updateDailyLearn: (
    dailyLearn: number
  ) => Promise<{ ok: boolean; plan?: StudyPlan | null; error?: string }>
  finishDailyPlan: (learnedToday: number) => Promise<{ ok: boolean; error?: string }>
  savePreferences: (
    prefs: Partial<StudyPreferences>
  ) => Promise<{ ok: boolean; preferences: StudyPreferences; synced: boolean; error?: string }>
  getWordbooks: () => Promise<{ ok: boolean; books: RemoteWordBook[]; error?: string }>
  switchWordbook: (book: {
    id: number
    code: string
    name: string
    version?: number
  }) => Promise<{ ok: boolean; error?: string; state?: AppState }>
  prefetchWords: (ids: number[]) => void
  // Main -> renderer events (return unsubscribe function)
  onInit: (fn: (state: AppState) => void) => () => void
  onWordsUpdated: (fn: (patches: WordMetaPatch[]) => void) => () => void
  onCollapsed: (fn: (collapsed: boolean) => void) => () => void
  onPause: (fn: (paused: boolean) => void) => () => void
  onWalkmanCmd: (fn: (cmd: 'toggle' | 'next') => void) => () => void
  onOpenSettings: (fn: () => void) => () => void
  onSelectSkin: (fn: (skin: Skin) => void) => () => void
}
