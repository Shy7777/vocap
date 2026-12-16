// On-demand open-source bilingual example fetcher powered by Tatoeba (CC BY 2.0 FR).
// Returns English-Chinese example sentences with optional native speaker human audio URLs.
import type { WordExample } from '@shared/types'

const TATOEBA_API = 'https://tatoeba.org/en/api_v0/search'
const NEGATIVE_CACHE_TTL_MS = 10 * 60 * 1000
const negativeCache = new Map<string, number>()

interface TatoebaTranslation {
  text?: string
  lang?: string
  script?: string | null
}

interface TatoebaAudio {
  id?: number
}

interface TatoebaSentence {
  id?: number
  text?: string
  audios?: TatoebaAudio[]
  translations?: Array<TatoebaTranslation | TatoebaTranslation[]>
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function pickBestChineseTranslation(item: TatoebaSentence): string {
  const flat: TatoebaTranslation[] = []
  for (const group of item.translations || []) {
    if (Array.isArray(group)) {
      for (const t of group) flat.push(t)
    } else if (group && typeof group === 'object') {
      flat.push(group)
    }
  }
  const cmn = flat.filter((t) => t.lang === 'cmn' && typeof t.text === 'string' && t.text.trim())
  if (!cmn.length) return ''
  // Prefer Simplified Chinese (Hans) when tagged
  const hans = cmn.find((t) => t.script === 'Hans')
  return String((hans || cmn[0]).text || '').trim()
}

export async function fetchTatoebaExamples(word: string, maxCount = 3): Promise<WordExample[]> {
  const clean = String(word || '')
    .trim()
    .replace(/^[^A-Za-z]+|[^A-Za-z'-]+$/g, '')
  if (!clean || clean.length > 48 || /\s{2,}/.test(clean)) return []

  const key = clean.toLowerCase()
  const negAt = negativeCache.get(key)
  if (negAt && Date.now() - negAt < NEGATIVE_CACHE_TTL_MS) {
    return []
  }

  try {
    const url = `${TATOEBA_API}?from=eng&to=cmn&query=${encodeURIComponent(clean)}&orphans=no&unapproved=no`
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Vocap/1.4 (https://github.com/huangjunsen0406/vocap)'
      },
      signal: AbortSignal.timeout(7_000)
    })
    if (!res.ok) {
      negativeCache.set(key, Date.now())
      return []
    }
    const json = (await res.json()) as { results?: TatoebaSentence[] }
    const results = Array.isArray(json.results) ? json.results : []
    if (!results.length) {
      negativeCache.set(key, Date.now())
      return []
    }

    const exactRe = new RegExp(`\\b${escapeRegExp(clean)}(?:s|es|ed|ing|d)?\\b`, 'i')
    const scored: Array<{ ex: WordExample; score: number }> = []
    const seenEn = new Set<string>()

    for (const s of results) {
      const en = String(s.text || '').trim()
      if (!en || en.length < 8 || en.length > 160) continue
      const enKey = en.toLowerCase()
      if (seenEn.has(enKey)) continue
      const zh = pickBestChineseTranslation(s)
      if (!zh) continue
      const hasWord = exactRe.test(en)
      if (!hasWord) continue

      const audioId = Array.isArray(s.audios)
        ? s.audios.find((a) => Number(a?.id) > 0)?.id
        : undefined
      const hasAudio = Boolean(audioId)
      seenEn.add(enKey)

      // Prefer human-recorded audio and natural concise sentences (25-95 chars)
      let score = hasAudio ? 100 : 0
      if (en.length >= 20 && en.length <= 95) score += 20
      else if (en.length <= 130) score += 10

      scored.push({
        score,
        ex: {
          e: en,
          c: zh,
          b: hasAudio ? 'Tatoeba 真人双语例句 (CC BY)' : 'Tatoeba 双语例句 (CC BY)',
          u: hasAudio ? `https://tatoeba.org/audio/download/${audioId}` : '',
          i: ''
        }
      })
    }

    scored.sort((a, b) => b.score - a.score)
    const out = scored.slice(0, maxCount).map((x) => x.ex)
    if (!out.length) {
      negativeCache.set(key, Date.now())
    }
    return out
  } catch {
    negativeCache.set(key, Date.now())
    return []
  }
}
