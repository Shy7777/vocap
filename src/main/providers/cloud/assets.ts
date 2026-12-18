// Runtime cache-backed wordbook & entry manager — zero bundled copyrighted assets.
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type {
  AccentType,
  BookMeta,
  CacheStats,
  ChapterItem,
  CloudNewWordEntry,
  DictLookupResult,
  WordDetail,
  WordItem,
  WordMetaPatch,
  WordSense
} from '@shared/types'
import { downloadAndParseWordbook, fetchAndDecodeZpk, type ParsedWordbook } from './bookLoader'
import { buildLookupCandidates, cleanLookupQuery } from '../../dictService'

interface CachedMetaEntry {
  us: string
  uk: string
  senses: WordSense[]
}

const PREFETCH_CONCURRENCY = 3
const PREFETCH_GAP_MS = 120

export interface ZpkLookupEntry {
  word_id: number
  word: string
  zpk: string
}

export type ZpkWordResolver = (words: string[]) => Promise<ZpkLookupEntry[]>

export class VocapAssets {
  private cacheRoot: string
  private booksDir: string
  private detailsDir: string
  private audioDir: string
  private tmpDir: string
  private metaIndexPath: string
  private dictCachePath: string

  private activeBook: ParsedWordbook = {
    meta: { book: '', name: '未选择词书', bookId: 0, count: 0 },
    words: [],
    chapters: [],
    hasNativeChapters: false,
    mainWordMap: {}
  }

  private wordById = new Map<number, WordItem>()
  private metaIndex: Record<string, CachedMetaEntry> = {}
  private dictCache: Record<string, DictLookupResult> = {}
  private detailMem = new Map<number, WordDetail>()
  private inFlight = new Map<number, Promise<WordDetail | null>>()
  private prefetchQueue: number[] = []
  private prefetchQueuedSet = new Set<number>()
  private prefetchActive = 0
  private metaDirty = false
  private metaSaveTimer: NodeJS.Timeout | null = null
  private onMetaUpdated?: (patches: WordMetaPatch[]) => void

  constructor(onMetaUpdated?: (patches: WordMetaPatch[]) => void) {
    this.onMetaUpdated = onMetaUpdated
    this.cacheRoot = path.join(app.getPath('userData'), 'cache')
    this.booksDir = path.join(this.cacheRoot, 'books')
    this.detailsDir = path.join(this.cacheRoot, 'details')
    this.audioDir = path.join(this.cacheRoot, 'audio')
    this.tmpDir = path.join(this.cacheRoot, 'tmp')
    this.metaIndexPath = path.join(this.cacheRoot, 'word-meta.json')
    this.dictCachePath = path.join(this.cacheRoot, 'dict-lookup.json')

    for (const d of [this.cacheRoot, this.booksDir, this.detailsDir, this.audioDir, this.tmpDir]) {
      fs.mkdirSync(d, { recursive: true })
    }

    this.metaIndex = this.readJson<Record<string, CachedMetaEntry>>(this.metaIndexPath, {})
    this.dictCache = this.readJson<Record<string, DictLookupResult>>(this.dictCachePath, {})
  }

  private readJson<T>(filePath: string, fallback: T): T {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T
    } catch {
      return fallback
    }
  }

  private writeJson(filePath: string, data: unknown): void {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true })
      fs.writeFileSync(filePath, JSON.stringify(data), 'utf8')
    } catch (err) {
      console.error(`[assets] failed writing ${path.basename(filePath)}:`, err)
    }
  }

  private scheduleSaveMetaIndex(): void {
    this.metaDirty = true
    if (this.metaSaveTimer) return
    this.metaSaveTimer = setTimeout(() => {
      this.metaSaveTimer = null
      if (this.metaDirty) {
        this.metaDirty = false
        this.writeJson(this.metaIndexPath, this.metaIndex)
      }
    }, 800)
  }

  flushCaches(): void {
    if (this.metaSaveTimer) {
      clearTimeout(this.metaSaveTimer)
      this.metaSaveTimer = null
    }
    if (this.metaDirty) {
      this.metaDirty = false
      this.writeJson(this.metaIndexPath, this.metaIndex)
    }
  }

  private bookCacheFile(code: string, version?: number): string {
    const safeCode = code.replace(/[^A-Za-z0-9_-]/g, '_')
    const ver = Math.max(1, Number(version) || 1)
    return path.join(this.booksDir, `${safeCode}_v${ver}.json`)
  }

  private applyBook(parsed: ParsedWordbook): void {
    // Hydrate words with any already-cached phonetics & senses from local word-meta.json
    const hydratedWords = parsed.words.map((w) => {
      const m = this.metaIndex[String(w.id)]
      if (!m) return w
      return {
        ...w,
        us: m.us || w.us,
        uk: m.uk || w.uk,
        senses: m.senses?.length ? m.senses : w.senses
      }
    })
    this.activeBook = {
      ...parsed,
      meta: {
        ...parsed.meta,
        hasNativeChapters: parsed.hasNativeChapters
      },
      words: hydratedWords
    }
    this.wordById.clear()
    for (const w of hydratedWords) {
      this.wordById.set(w.id, w)
    }
    // Reset pending prefetch queue from previous book
    this.prefetchQueue = []
    this.prefetchQueuedSet.clear()
  }

  loadCachedBook(code: string, version?: number): boolean {
    if (!code) return false
    const exact = this.bookCacheFile(code, version)
    let targetPath: string | null = fs.existsSync(exact) ? exact : null
    if (!targetPath) {
      const safePrefix = `${code.replace(/[^A-Za-z0-9_-]/g, '_')}_v`
      try {
        const hit = fs
          .readdirSync(this.booksDir)
          .filter((f) => f.startsWith(safePrefix) && f.endsWith('.json'))
          .sort()
          .pop()
        if (hit) targetPath = path.join(this.booksDir, hit)
      } catch {
        // ignore
      }
    }
    if (!targetPath) return false
    const parsed = this.readJson<ParsedWordbook | null>(targetPath, null)
    if (!parsed || !Array.isArray(parsed.words) || parsed.words.length === 0) return false
    this.applyBook(parsed)
    return true
  }

  async ensureBook(meta: {
    bookId: number
    code: string
    name: string
    version?: number
  }): Promise<{ ok: boolean; error?: string }> {
    if (!meta.code || meta.code === 'V3_NEW_WORD') {
      return { ok: false, error: '该词书不支持离线包下载' }
    }
    const cacheFile = this.bookCacheFile(meta.code, meta.version)
    if (fs.existsSync(cacheFile)) {
      const cached = this.readJson<ParsedWordbook | null>(cacheFile, null)
      if (cached && Array.isArray(cached.words) && cached.words.length > 0) {
        // Keep latest display name / bookId synced
        cached.meta.bookId = meta.bookId || cached.meta.bookId
        if (meta.name) cached.meta.name = meta.name
        this.applyBook(cached)
        return { ok: true }
      }
    }

    try {
      const parsed = await downloadAndParseWordbook(meta, this.tmpDir)
      this.writeJson(cacheFile, parsed)
      this.applyBook(parsed)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  loadVirtualWordbook(
    meta: { bookId: number; code: string; name: string },
    entries: CloudNewWordEntry[]
  ): void {
    const sorted = [...entries]
      .filter((e) => Number.isFinite(e.wi) && e.wi > 0 && e.wd)
      .sort((a, b) => (b.ut || '').localeCompare(a.ut || '') || b.wi - a.wi)
    const words: WordItem[] = sorted.map((entry, idx) => ({
      id: entry.wi,
      w: entry.wd,
      seq: idx + 1,
      zpk: entry.zu || '',
      us: '',
      uk: '',
      senses: [],
      root: null,
      syn: [],
      fam: []
    }))
    const groupSize = 20
    const chapters: ChapterItem[] = []
    for (let i = 0; i < words.length; i += groupSize) {
      const slice = words.slice(i, i + groupSize)
      const idx = Math.floor(i / groupSize) + 1
      chapters.push({
        id: idx,
        name: `第 ${idx} 组（${i + 1}-${i + slice.length}）`,
        words: slice.map((w) => w.id)
      })
    }
    this.applyBook({
      meta: {
        book: meta.code,
        name: meta.name || '生词本',
        bookId: meta.bookId,
        count: words.length,
        hasNativeChapters: false
      },
      words,
      chapters,
      hasNativeChapters: false,
      mainWordMap: {}
    })
  }

  hasLoadedBook(): boolean {
    return this.activeBook.words.length > 0 || this.activeBook.meta.book === 'V3_NEW_WORD'
  }

  clearActiveBook(): void {
    this.activeBook = {
      meta: { book: '', name: '未选择词书', bookId: 0, count: 0 },
      words: [],
      chapters: [],
      hasNativeChapters: false,
      mainWordMap: {}
    }
    this.wordById.clear()
    this.prefetchQueue = []
    this.prefetchQueuedSet.clear()
  }

  getBookMeta(): BookMeta {
    return this.activeBook.meta
  }

  getWords(): WordItem[] {
    return this.activeBook.words
  }

  getWord(id: number): WordItem | undefined {
    return this.wordById.get(id)
  }

  getChapters(): ChapterItem[] {
    return this.activeBook.chapters || []
  }

  private readCachedDetail(id: number): WordDetail | null {
    const inMem = this.detailMem.get(id)
    if (inMem) return inMem
    const p = path.join(this.detailsDir, `${id}.json`)
    if (!fs.existsSync(p)) return null
    const parsed = this.readJson<WordDetail | null>(p, null)
    if (parsed) {
      this.detailMem.set(id, parsed)
    }
    return parsed
  }

  private mergeDetailIntoWord(id: number, detail: WordDetail): WordMetaPatch | null {
    const w = this.wordById.get(id)
    const patch: WordMetaPatch = {
      id,
      us: detail.us || w?.us || '',
      uk: detail.uk || w?.uk || '',
      senses: detail.senses?.length ? detail.senses : w?.senses || []
    }
    if (patch.senses.length || patch.us || patch.uk) {
      this.metaIndex[String(id)] = {
        us: patch.us,
        uk: patch.uk,
        senses: patch.senses
      }
      this.scheduleSaveMetaIndex()
    }
    if (w) {
      const changed =
        w.us !== patch.us ||
        w.uk !== patch.uk ||
        (w.senses?.length || 0) !== patch.senses.length ||
        w.senses?.[0]?.i !== patch.senses[0]?.i
      w.us = patch.us
      w.uk = patch.uk
      w.senses = patch.senses
      if (changed) return patch
    }
    return null
  }

  async getDetail(id: number): Promise<WordDetail | null> {
    const numId = Number(id)
    if (!Number.isFinite(numId) || numId <= 0) return null

    const cached = this.readCachedDetail(numId)
    if (cached) {
      const patch = this.mergeDetailIntoWord(numId, cached)
      if (patch) this.onMetaUpdated?.([patch])
      return cached
    }

    const existing = this.inFlight.get(numId)
    if (existing) return existing

    const wordItem = this.wordById.get(numId)
    if (!wordItem?.zpk) return null

    const task = (async (): Promise<WordDetail | null> => {
      try {
        const mainWord = this.activeBook.mainWordMap[String(numId)] || ''
        const decoded = await fetchAndDecodeZpk(wordItem.zpk, numId, [
          mainWord,
          wordItem.w,
          wordItem.w.toLowerCase()
        ])
        if (!decoded) return null

        this.detailMem.set(numId, decoded.detail)
        this.writeJson(path.join(this.detailsDir, `${numId}.json`), decoded.detail)

        if (decoded.audioUs) {
          fs.writeFileSync(path.join(this.audioDir, `${numId}.us.mp3`), decoded.audioUs)
        }
        if (decoded.audioUk) {
          fs.writeFileSync(path.join(this.audioDir, `${numId}.uk.mp3`), decoded.audioUk)
        }

        const patch = this.mergeDetailIntoWord(numId, decoded.detail)
        if (patch) {
          this.onMetaUpdated?.([patch])
        }
        return decoded.detail
      } catch {
        return null
      } finally {
        this.inFlight.delete(numId)
      }
    })()

    this.inFlight.set(numId, task)
    return task
  }

  enqueuePrefetch(ids: number[]): void {
    for (const raw of ids) {
      const id = Number(raw)
      if (!Number.isFinite(id) || id <= 0) continue
      if (this.prefetchQueuedSet.has(id)) continue
      if (this.detailMem.has(id)) continue
      const p = path.join(this.detailsDir, `${id}.json`)
      if (fs.existsSync(p)) {
        // Hydrate word meta quickly from disk if missing in memory
        const w = this.wordById.get(id)
        if (w && !w.senses?.length) {
          const d = this.readCachedDetail(id)
          if (d) {
            const patch = this.mergeDetailIntoWord(id, d)
            if (patch) this.onMetaUpdated?.([patch])
          }
        }
        continue
      }
      if (!this.wordById.get(id)?.zpk) continue
      this.prefetchQueuedSet.add(id)
      this.prefetchQueue.push(id)
    }
    this.drainPrefetch()
  }

  private drainPrefetch(): void {
    while (this.prefetchActive < PREFETCH_CONCURRENCY && this.prefetchQueue.length > 0) {
      const id = this.prefetchQueue.shift()
      if (id == null) break
      this.prefetchActive += 1
      void this.getDetail(id).finally(() => {
        this.prefetchQueuedSet.delete(id)
        setTimeout(() => {
          this.prefetchActive = Math.max(0, this.prefetchActive - 1)
          this.drainPrefetch()
        }, PREFETCH_GAP_MS)
      })
    }
  }

  async getAudioBase64(id: number | string, kind: AccentType): Promise<string | null> {
    const numId = Number(id)
    if (!Number.isFinite(numId) || numId <= 0) return null
    const fn = `${numId}.${kind === 'UK' ? 'uk' : 'us'}.mp3`
    const filePath = path.join(this.audioDir, fn)
    if (fs.existsSync(filePath)) {
      try {
        return fs.readFileSync(filePath).toString('base64')
      } catch {
        return null
      }
    }
    // Extract word mp3 on demand from zpk and cache locally
    await this.getDetail(numId)
    if (fs.existsSync(filePath)) {
      try {
        return fs.readFileSync(filePath).toString('base64')
      } catch {
        return null
      }
    }
    return null
  }

  // Zero bundled proprietary letter audio; renderer cleanly uses system TTS for letter spell-out
  getAlphabetBase64(): string | null {
    return null
  }

  async lookupWord(
    rawWord: string,
    resolveZpks?: ZpkWordResolver
  ): Promise<DictLookupResult | null> {
    const q = cleanLookupQuery(rawWord)
    if (!q) return null
    const low = q.toLowerCase()
    const candidates = buildLookupCandidates(q)

    // 1. Active wordbook exact, dot-abbreviation, or stem match
    for (const cand of candidates) {
      const inBook = this.activeBook.words.find((w) => {
        const wl = w.w.toLowerCase()
        return wl === cand || wl.replace(/\.$/, '') === cand
      })
      if (!inBook) continue
      if (!inBook.senses?.length) {
        await this.getDetail(inBook.id)
      }
      if (inBook.senses?.length) {
        const wLow = inBook.w.toLowerCase()
        return {
          query: q,
          word: inBook.w,
          lemma: wLow !== low && wLow !== `${low}.` ? wLow : undefined,
          us: inBook.us,
          uk: inBook.uk,
          senses: inBook.senses,
          source: 'book'
        }
      }
    }

    // 2. Local lookup cache (exact or stem)
    for (const cand of candidates) {
      const cached = this.dictCache[cand]
      if (cached && cached.senses?.length) {
        return {
          ...cached,
          query: q,
          lemma: cached.word.toLowerCase() !== low ? cached.word.toLowerCase() : cached.lemma
        }
      }
    }

    // 3. On-demand official ZPK lookup via GET bb/zpks/by-words + fetchAndDecodeZpk (cached locally)
    if (!resolveZpks) return null
    try {
      const entries = await resolveZpks(candidates)
      if (!entries.length) return null

      // Prefer exact match; otherwise follow candidate stem priority order
      const byLower = new Map<string, ZpkLookupEntry>()
      for (const e of entries) {
        byLower.set(e.word.toLowerCase(), e)
      }
      let picked: ZpkLookupEntry | undefined
      for (const cand of candidates) {
        const hit = byLower.get(cand)
        if (hit) {
          picked = hit
          break
        }
      }
      if (!picked) picked = entries[0]

      const decoded = await fetchAndDecodeZpk(picked.zpk, picked.word_id, [
        picked.word,
        picked.word.toLowerCase(),
        q,
        low
      ])
      if (!decoded) return null
      if (picked.word_id > 0) {
        if (decoded.audioUs?.length) {
          fs.writeFileSync(path.join(this.audioDir, `${picked.word_id}.us.mp3`), decoded.audioUs)
        }
        if (decoded.audioUk?.length) {
          fs.writeFileSync(path.join(this.audioDir, `${picked.word_id}.uk.mp3`), decoded.audioUk)
        }
      }

      const senses = decoded.detail.senses || []
      if (!senses.length) return null

      const pickedLower = picked.word.toLowerCase()
      const result: DictLookupResult = {
        query: q,
        word: picked.word,
        lemma: pickedLower !== low && pickedLower !== `${low}.` ? pickedLower : undefined,
        us: decoded.detail.us || '',
        uk: decoded.detail.uk || '',
        senses,
        source: 'cloud'
      }
      this.dictCache[pickedLower] = { ...result, query: picked.word, lemma: undefined }
      if (pickedLower !== low) {
        this.dictCache[low] = result
      }
      this.writeJson(this.dictCachePath, this.dictCache)
      return result
    } catch (err) {
      return {
        query: q,
        word: q,
        us: '',
        uk: '',
        senses: [],
        error:
          err instanceof Error ? `查词失败：${err.message.slice(0, 60)}` : '查词请求超时或网络异常'
      }
    }
  }

  getCacheStats(): CacheStats {
    let audio = 0
    let words = 0
    try {
      for (const file of fs.readdirSync(this.audioDir)) {
        audio += fs.statSync(path.join(this.audioDir, file)).size
      }
    } catch {
      // ignore
    }
    try {
      words = fs.readdirSync(this.detailsDir).filter((f) => f.endsWith('.json')).length
    } catch {
      // ignore
    }
    return { audio, words }
  }
}
