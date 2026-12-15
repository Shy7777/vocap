// Local offline SQLite VocabProvider — zero third-party server or copyright asset dependencies.
import type {
  AccentType,
  BookMeta,
  CacheStats,
  ChapterItem,
  DashboardData,
  DictLookupResult,
  ImportWordbookPreview,
  LocalWordBookMeta,
  OverviewData,
  ProgressState,
  SignInResult,
  StudyPlan,
  WordDetail,
  WordItem,
  WordMark
} from '@shared/types'
import { LOCAL_CAPABILITIES, type VocabProvider } from '../types'
import { parseImportSource } from './importer'
import { LocalVocapDb } from './localDb'

export class LocalVocabProvider implements VocabProvider {
  readonly mode = 'local' as const
  readonly capabilities = LOCAL_CAPABILITIES

  private db = new LocalVocapDb()
  private cache: {
    meta: BookMeta
    words: WordItem[]
    chapters: ChapterItem[]
    progress: ProgressState
  } | null = null

  private ensureCache(): NonNullable<LocalVocabProvider['cache']> {
    if (!this.cache) {
      this.cache = this.db.loadActiveBookBundle()
    }
    return this.cache
  }

  invalidate(): void {
    this.cache = null
  }

  getBookMeta(): BookMeta {
    return this.ensureCache().meta
  }

  getWords(): WordItem[] {
    return this.ensureCache().words
  }

  getChapters(): ChapterItem[] {
    return this.ensureCache().chapters
  }

  getLocalBooks(): LocalWordBookMeta[] {
    return this.db.listBooks()
  }

  getProgress(): ProgressState {
    return this.ensureCache().progress
  }

  getPlan(): StudyPlan {
    return this.db.getPlan()
  }

  getDashboardSnapshot(): DashboardData {
    return this.db.getDashboard()
  }

  getCacheStats(): CacheStats {
    return {
      audio: this.db.getDbFileSize(),
      words: this.ensureCache().words.length
    }
  }

  async getDetail(id: number): Promise<WordDetail | null> {
    return this.db.getWordDetail(id)
  }

  async lookupWord(word: string): Promise<DictLookupResult | null> {
    return this.db.lookupWord(word)
  }

  async getAudioBase64(_id: number, _kind: AccentType): Promise<string | null> {
    // Local mode delegates speech synthesis cleanly to Custom TTS -> Free Edge-TTS -> System TTS
    return null
  }

  getAlphabetBase64(): string | null {
    return null
  }

  markWord(
    id: number,
    _word: string,
    mark: WordMark,
    retention?: number
  ): {
    mark: WordMark
    progress: ProgressState
    intervalDays?: number
    intervalLabel?: string
    requeueGap?: number
    graduated?: boolean
  } {
    const outcome = this.db.markWord(id, mark, retention)
    this.invalidate()
    return {
      mark,
      progress: this.ensureCache().progress,
      intervalDays: outcome?.intervalDays,
      intervalLabel: outcome?.label,
      requeueGap: outcome?.requeueGap,
      graduated: outcome?.graduated
    }
  }

  toggleFav(id: number, on: boolean): boolean {
    const res = this.db.toggleFav(id, on)
    this.invalidate()
    return res
  }

  async updateDailyLearn(
    dailyLearn: number
  ): Promise<{ ok: boolean; plan?: StudyPlan | null; error?: string }> {
    this.db.setDailyLearn(dailyLearn)
    return { ok: true, plan: this.db.getPlan() }
  }

  async finishDailyPlan(_learnedToday: number): Promise<{ ok: boolean; error?: string }> {
    this.db.signInToday()
    return { ok: true }
  }

  async signIn(): Promise<SignInResult> {
    return this.db.signInToday()
  }

  async pullDashboard(): Promise<{ ok: boolean; data?: DashboardData | null; error?: string }> {
    return { ok: true, data: this.db.getDashboard() }
  }

  async pullOverview(_force = false): Promise<{
    ok: boolean
    data?: OverviewData | null
    error?: string
  }> {
    return { ok: true, data: this.db.getOverview() }
  }

  async recordDuration(
    ms: number,
    _startedAt: number
  ): Promise<{ rc?: number; ok: boolean; skipped?: boolean }> {
    if (!ms || ms < 5000) return { ok: true, skipped: true }
    this.db.addDuration(ms)
    return { ok: true }
  }

  prefetchWords(_ids: number[]): void {
    // All local words are already stored in SQLite WAL
  }

  previewImport(params: {
    filePath?: string
    rawText?: string
    fileName?: string
  }): ImportWordbookPreview {
    try {
      const parsed = parseImportSource(params)
      return {
        ok: true,
        filePath: params.filePath,
        suggestedName: parsed.suggestedName,
        format: parsed.format,
        totalCount: parsed.words.length,
        hasChapters: parsed.hasChapters,
        sample: parsed.words.slice(0, 5).map((w) => ({
          w: w.w,
          us: w.us || undefined,
          uk: w.uk || undefined,
          meaning: w.senses[0] ? `${w.senses[0].p ? `${w.senses[0].p} ` : ''}${w.senses[0].i}` : '',
          example: w.ex[0]?.e || undefined,
          chapter: w.chapter
        }))
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  importWordbook(params: {
    filePath?: string
    rawText?: string
    fileName?: string
    name: string
    desc?: string
  }): { ok: boolean; book?: LocalWordBookMeta; error?: string } {
    try {
      const parsed = parseImportSource(params)
      const book = this.db.importBook(parsed, params.name, params.desc || '')
      this.invalidate()
      return { ok: true, book }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  switchBook(bookId: number): { ok: boolean; error?: string } {
    const books = this.db.listBooks()
    if (!books.some((b) => b.id === bookId)) {
      return { ok: false, error: '未找到该本地词书' }
    }
    this.db.setActiveBookId(bookId)
    this.invalidate()
    return { ok: true }
  }

  deleteBook(bookId: number): { ok: boolean; error?: string } {
    const ok = this.db.deleteBook(bookId)
    this.invalidate()
    return ok ? { ok: true } : { ok: false, error: '删除失败，未找到该词书' }
  }

  exportBookPayload(bookId: number): Record<string, unknown> | null {
    return this.db.exportBookPayload(bookId)
  }

  exportBackupPayload(): Record<string, unknown> {
    return this.db.exportFullBackupPayload()
  }

  importBackupPayload(payload: Record<string, unknown>): {
    importedBooks: number
    mergedProgress: number
    mergedDays: number
  } {
    const res = this.db.importBackupPayload(payload)
    this.invalidate()
    return res
  }

  enrichBookWithEcdict(
    bookId: number,
    lookupEcdict: (word: string) => DictLookupResult | null
  ): { checkedCount: number; updatedCount: number } {
    const res = this.db.enrichBookWithEcdict(bookId, lookupEcdict)
    this.invalidate()
    return res
  }

  addWordToNotebook(params: {
    word: string
    us?: string
    uk?: string
    senses?: WordItem['senses']
    example?: string
    exampleZh?: string
  }): { bookId: number; wordId: number; added: boolean; bookName: string } {
    const res = this.db.addWordToNotebook(params)
    this.invalidate()
    return res
  }

  flush(): void {
    this.db.close()
  }
}
