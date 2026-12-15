import type {
  AccentType,
  BookMeta,
  CacheStats,
  ChapterItem,
  DashboardData,
  DataSourceMode,
  DictLookupResult,
  LocalWordBookMeta,
  OverviewData,
  ProgressState,
  ProviderCapabilities,
  SignInResult,
  StudyPlan,
  WordDetail,
  WordItem,
  WordMark
} from '@shared/types'

export const CLOUD_CAPABILITIES: ProviderCapabilities = {
  mode: 'cloud',
  hasAccount: true,
  canImportBook: false,
  hasCloudSync: true,
  hasRemoteCatalog: true
}

export const LOCAL_CAPABILITIES: ProviderCapabilities = {
  mode: 'local',
  hasAccount: false,
  canImportBook: true,
  hasCloudSync: false,
  hasRemoteCatalog: false
}

export interface VocabProvider {
  readonly mode: DataSourceMode
  readonly capabilities: ProviderCapabilities

  getBookMeta(): BookMeta
  getWords(): WordItem[]
  getChapters(): ChapterItem[]
  getLocalBooks(): LocalWordBookMeta[]
  getProgress(): ProgressState
  getPlan(): StudyPlan | null
  getDashboardSnapshot(): DashboardData | null
  getCacheStats(): CacheStats

  getDetail(id: number): Promise<WordDetail | null>
  lookupWord(word: string): Promise<DictLookupResult | null>
  getAudioBase64(id: number, kind: AccentType): Promise<string | null>
  getAlphabetBase64(): string | null

  markWord(
    id: number,
    word: string,
    mark: WordMark,
    retention?: number
  ): {
    mark: WordMark
    progress: ProgressState
    intervalDays?: number
    intervalLabel?: string
    requeueGap?: number
    graduated?: boolean
  }
  toggleFav(id: number, on: boolean): boolean
  updateDailyLearn(
    dailyLearn: number
  ): Promise<{ ok: boolean; plan?: StudyPlan | null; error?: string }>
  finishDailyPlan(learnedToday: number): Promise<{ ok: boolean; error?: string }>
  signIn(): Promise<SignInResult>
  pullDashboard(): Promise<{ ok: boolean; data?: DashboardData | null; error?: string }>
  pullOverview(
    force?: boolean
  ): Promise<{ ok: boolean; data?: OverviewData | null; error?: string }>
  recordDuration(
    ms: number,
    startedAt: number
  ): Promise<{ rc?: number; ok: boolean; skipped?: boolean; error?: string }>
  prefetchWords(ids: number[]): void
  flush(): void
}
