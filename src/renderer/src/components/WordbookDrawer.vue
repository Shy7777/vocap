<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileDown,
  Filter,
  Headphones,
  PenTool,
  Search,
  Star,
  Volume2,
  X
} from '@lucide/vue'
import type { AccentType, BookMeta, ChapterItem, ProgressState, WordItem } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Badge } from '@renderer/components/ui/badge'
import { Card } from '@renderer/components/ui/card'
import { Input } from '@renderer/components/ui/input'
import { Switch } from '@renderer/components/ui/switch'
import { useAudio } from '@renderer/composables/useAudio'
import { useWindowDrag } from '@renderer/composables/useWindowDrag'
import LessonSelector from './LessonSelector.vue'

export type WordbookTab = 'all' | 'unlearned' | 'reviewing' | 'mastered' | 'known'

const props = withDefaults(
  defineProps<{
    book: BookMeta
    words: WordItem[]
    chapters: ChapterItem[]
    progress: ProgressState
    accent: AccentType
    initialTab?: WordbookTab
    initialDateFilter?: string | null
    showBack?: boolean
    registerEscHandler: (fn: () => boolean) => () => void
  }>(),
  {
    initialTab: 'all',
    initialDateFilter: null,
    showBack: false
  }
)

const emit = defineEmits<{
  close: []
  back: []
  toggleFav: [id: number]
  openWalkman: [wordIds: number[], title: string]
  openDictation: [wordIds: number[], title: string]
  toast: [message: string, tone?: 'default' | 'success' | 'warning']
}>()

const audio = useAudio()
const { onHeaderMouseDown } = useWindowDrag()

const activeTab = ref<WordbookTab>(props.initialTab)
const showDetails = ref(false)
const searchOpen = ref(false)
const searchQuery = ref('')
const unitFilterOpen = ref(false)
const selectedUnitIds = ref<number[]>([])
const dateFilter = ref<string>(props.initialDateFilter || 'all')
const expandedGroups = ref<Set<string>>(
  new Set(['ch:1', 'ch:2', 'ch:3', 'ch:4', 'ch:5', 'date:今天'])
)
const expandedWordIds = ref<Set<number>>(new Set())

const wordById = computed(() => {
  const m = new Map<number, WordItem>()
  for (const w of props.words) m.set(w.id, w)
  return m
})

const formatDateGroup = (ts?: number): string => {
  if (!ts) return '更早'
  const d = new Date(ts)
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startYesterday = startToday - 86400000
  if (ts >= startToday) return '今天'
  if (ts >= startYesterday) return '昨天'
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const isKnownWord = (id: number): boolean => {
  const key = String(id)
  const rec = props.progress.learned?.[key]
  return rec?.mark === 'known' || rec?.st === 9 || props.progress.marks?.[key] === 'known'
}

const isMasteredWord = (id: number): boolean => {
  return props.progress.learned?.[String(id)]?.st === 4
}

const tabWords = computed(() => {
  const learned = props.progress.learned || {}
  const all = props.words
  const unlearned: WordItem[] = []
  const reviewing: WordItem[] = []
  const mastered: WordItem[] = []
  const known: WordItem[] = []

  for (const w of all) {
    const rec = learned[String(w.id)]
    if (isKnownWord(w.id)) {
      known.push(w)
    } else if (isMasteredWord(w.id)) {
      mastered.push(w)
    } else if (rec) {
      reviewing.push(w)
    } else {
      unlearned.push(w)
    }
  }

  reviewing.sort((a, b) => (learned[String(b.id)]?.at || 0) - (learned[String(a.id)]?.at || 0))
  known.sort((a, b) => (learned[String(b.id)]?.at || 0) - (learned[String(a.id)]?.at || 0))
  mastered.sort((a, b) => (learned[String(b.id)]?.at || 0) - (learned[String(a.id)]?.at || 0))

  return { all, unlearned, reviewing, mastered, known }
})

const tabsMeta = computed<Array<{ key: WordbookTab; label: string; count: number }>>(() => [
  { key: 'all', label: '全部', count: tabWords.value.all.length },
  { key: 'unlearned', label: '未学习', count: tabWords.value.unlearned.length },
  { key: 'reviewing', label: '复习中', count: tabWords.value.reviewing.length },
  { key: 'mastered', label: '复习完成', count: tabWords.value.mastered.length },
  { key: 'known', label: '已标熟', count: tabWords.value.known.length }
])

const unlearnedIdSet = computed(() => new Set(tabWords.value.unlearned.map((w) => w.id)))

const availableReviewDates = computed(() => {
  const learned = props.progress.learned || {}
  const order: string[] = []
  const seen = new Set<string>()
  for (const w of tabWords.value.reviewing) {
    const g = formatDateGroup(learned[String(w.id)]?.at)
    if (!seen.has(g)) {
      seen.add(g)
      order.push(g)
    }
  }
  return order
})

const matchesSearch = (w: WordItem, q: string): boolean => {
  if (!q) return true
  if (w.w.toLowerCase().includes(q)) return true
  return (w.senses || []).some((s) => s.i.toLowerCase().includes(q))
}

interface WordGroup {
  key: string
  title: string
  words: WordItem[]
}

const displayGroups = computed<WordGroup[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const tab = activeTab.value

  if (tab === 'all' || tab === 'unlearned') {
    const allowed = tab === 'unlearned' ? unlearnedIdSet.value : null
    const unitSet = selectedUnitIds.value.length ? new Set(selectedUnitIds.value) : null
    const groups: WordGroup[] = []
    for (const ch of props.chapters) {
      if (unitSet && !unitSet.has(ch.id)) continue
      const list = ch.words
        .filter((id) => !allowed || allowed.has(id))
        .map((id) => wordById.value.get(id))
        .filter((w): w is WordItem => !!w && matchesSearch(w, q))
      if (!list.length) continue
      groups.push({
        key: `ch:${ch.id}`,
        title: ch.name,
        words: list
      })
    }
    return groups
  }

  if (tab === 'reviewing') {
    const learned = props.progress.learned || {}
    const map = new Map<string, WordItem[]>()
    for (const w of tabWords.value.reviewing) {
      if (!matchesSearch(w, q)) continue
      const label = formatDateGroup(learned[String(w.id)]?.at)
      if (dateFilter.value !== 'all' && label !== dateFilter.value) continue
      const arr = map.get(label) || []
      arr.push(w)
      map.set(label, arr)
    }
    return Array.from(map.entries()).map(([label, list]) => ({
      key: `date:${label}`,
      title: label,
      words: list
    }))
  }

  const list = (tab === 'mastered' ? tabWords.value.mastered : tabWords.value.known).filter((w) =>
    matchesSearch(w, q)
  )
  if (!list.length) return []
  return [
    {
      key: `flat:${tab}`,
      title: tab === 'mastered' ? '已掌握词表' : '已标熟词表',
      words: list
    }
  ]
})

const currentFilteredWordIds = computed<number[]>(() => {
  const seen = new Set<number>()
  const ids: number[] = []
  for (const g of displayGroups.value) {
    for (const w of g.words) {
      if (!seen.has(w.id)) {
        seen.add(w.id)
        ids.push(w.id)
      }
    }
  }
  return ids
})

const forceExpandAll = computed(
  () =>
    searchQuery.value.trim().length > 0 ||
    selectedUnitIds.value.length > 0 ||
    activeTab.value === 'reviewing' ||
    activeTab.value === 'mastered' ||
    activeTab.value === 'known'
)

function isGroupExpanded(key: string): boolean {
  return forceExpandAll.value || expandedGroups.value.has(key)
}

function toggleGroup(key: string): void {
  const next = new Set(expandedGroups.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  expandedGroups.value = next
}

watch(
  [displayGroups, expandedGroups, showDetails],
  () => {
    const missing: number[] = []
    for (const g of displayGroups.value) {
      if (!isGroupExpanded(g.key)) continue
      for (const w of g.words) {
        if (!w.senses?.length) {
          missing.push(w.id)
          if (missing.length >= 24) break
        }
      }
      if (missing.length >= 24) break
    }
    if (missing.length) {
      window.api.prefetchWords(missing)
    }
  },
  { immediate: true }
)

function switchTab(next: WordbookTab): void {
  activeTab.value = next
  if (next !== 'unlearned') {
    selectedUnitIds.value = []
  }
  if (next !== 'reviewing') {
    dateFilter.value = 'all'
  }
}

function toggleSearch(): void {
  searchOpen.value = !searchOpen.value
  if (!searchOpen.value) {
    searchQuery.value = ''
  }
}

function toggleWordRow(w: WordItem): void {
  if (!showDetails.value) {
    const next = new Set(expandedWordIds.value)
    if (next.has(w.id)) next.delete(w.id)
    else next.add(w.id)
    expandedWordIds.value = next
  }
  void audio.playWord(w, props.accent)
}

function isRowExpanded(id: number): boolean {
  return showDetails.value || expandedWordIds.value.has(id)
}

function isFav(id: number): boolean {
  return !!props.progress.favs?.[String(id)]
}

function onUnitFilterConfirm(_wordIds: number[], chapterIds: number[]): void {
  selectedUnitIds.value = chapterIds
  unitFilterOpen.value = false
}

function clearUnitFilter(): void {
  selectedUnitIds.value = []
}

function currentLaunchTitle(prefix: string): string {
  const tabLabel = tabsMeta.value.find((t) => t.key === activeTab.value)?.label || '词表'
  return `${prefix} · ${tabLabel}`
}

function launchWalkman(): void {
  if (!currentFilteredWordIds.value.length) return
  emit('openWalkman', currentFilteredWordIds.value, currentLaunchTitle('随身听'))
}

const exportingPdf = ref(false)
const pdfSheetOpen = ref(false)
const pdfLimit = ref<number>(100) // 0 means all words
const pdfShuffle = ref(false)
const pdfShowPhonetics = ref(false)
const pdfIncludeAnswers = ref(true)
const pdfSkipEmpty = ref(false)
const ecdictInstalled = ref(false)

async function openPdfSheet(): Promise<void> {
  if (!currentFilteredWordIds.value.length) return
  pdfLimit.value = currentFilteredWordIds.value.length <= 100 ? 0 : 100
  pdfSkipEmpty.value = false
  pdfSheetOpen.value = true
  try {
    const st = await window.api.dictGetStatus()
    ecdictInstalled.value = !!st?.installed
  } catch {
    ecdictInstalled.value = false
  }
}

const pdfCandidateWords = computed(() => {
  const all = currentFilteredWordIds.value
    .map((id) => wordById.value.get(id))
    .filter((w): w is WordItem => !!w)
  return pdfSkipEmpty.value ? all.filter((w) => (w.senses || []).length > 0) : all
})

const pdfExportCount = computed(() => {
  const total = pdfCandidateWords.value.length
  if (pdfLimit.value <= 0) return total
  return Math.min(total, pdfLimit.value)
})

const pdfRawMissingCount = computed(() => {
  const all = currentFilteredWordIds.value
    .map((id) => wordById.value.get(id))
    .filter((w): w is WordItem => !!w)
  const slice = pdfLimit.value > 0 ? all.slice(0, pdfLimit.value) : all
  return slice.filter((w) => !(w.senses || []).length).length
})

const pdfMissingMeaningCount = computed(() => {
  const slice =
    pdfLimit.value > 0 ? pdfCandidateWords.value.slice(0, pdfLimit.value) : pdfCandidateWords.value
  return slice.filter((w) => !(w.senses || []).length).length
})

function launchDictation(): void {
  if (!currentFilteredWordIds.value.length) return
  emit('openDictation', currentFilteredWordIds.value, currentLaunchTitle('听写'))
}

async function confirmExportPdf(): Promise<void> {
  if (exportingPdf.value || !pdfCandidateWords.value.length) return
  exportingPdf.value = true
  try {
    let list = [...pdfCandidateWords.value]
    if (pdfShuffle.value) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[list[i], list[j]] = [list[j], list[i]]
      }
    }
    if (pdfLimit.value > 0) {
      list = list.slice(0, pdfLimit.value)
    }
    const words = list.map((w) => ({
      w: w.w,
      us: w.us || undefined,
      uk: w.uk || undefined,
      meaning: (w.senses || [])
        .slice(0, 2)
        .map((s) => `${s.p ? `${s.p} ` : ''}${s.i}`)
        .join('；')
    }))
    const tabLabel = tabsMeta.value.find((t) => t.key === activeTab.value)?.label || '词表'
    const res = await window.api.exportDictationPdf({
      title: `${props.book.name} · ${tabLabel}`,
      words,
      includeAnswers: pdfIncludeAnswers.value,
      showPhonetics: pdfShowPhonetics.value
    })
    if (res.ok && !res.canceled) {
      pdfSheetOpen.value = false
      const fileName = (res.path || '').split(/[\\/]/).pop() || '默写纸.pdf'
      const extra =
        res.enrichedCount && res.enrichedCount > 0
          ? `（已用离线词典补全 ${res.enrichedCount} 词）`
          : ''
      emit('toast', `已导出：${fileName}${extra}`, 'success')
    } else if (!res.ok) {
      emit('toast', `导出失败：${res.error || '未知错误'}`, 'warning')
    }
  } catch (err) {
    emit('toast', `导出失败：${err instanceof Error ? err.message : String(err)}`, 'warning')
  } finally {
    exportingPdf.value = false
  }
}

function goBack(): void {
  if (props.showBack) emit('back')
  else emit('close')
}

let unregisterEsc: (() => void) | null = null

onMounted(() => {
  unregisterEsc = props.registerEscHandler(() => {
    if (pdfSheetOpen.value) {
      pdfSheetOpen.value = false
      return true
    }
    if (unitFilterOpen.value) {
      unitFilterOpen.value = false
      return true
    }
    if (searchOpen.value) {
      toggleSearch()
      return true
    }
    return false
  })
})

onUnmounted(() => {
  unregisterEsc?.()
})
</script>

<template>
  <div class="lexis-drawer-surface fixed inset-0 z-30 flex flex-col overflow-hidden rounded-[22px]">
    <!-- Embedded Unit Filter overlay (reuses LessonSelector) -->
    <LessonSelector
      v-if="unitFilterOpen"
      :chapters="chapters"
      :words="words"
      :allowed-word-ids="activeTab === 'unlearned' ? unlearnedIdSet : undefined"
      :initial-selected-ids="selectedUnitIds"
      title="按单元筛选词表"
      confirm-text="应用筛选"
      @cancel="unitFilterOpen = false"
      @close="emit('close')"
      @confirm="onUnitFilterConfirm"
    />

    <template v-else>
      <!-- Header (§4.1) -->
      <div
        class="lexis-topbar flex items-center justify-between border-b border-line px-3.5 py-3 cursor-grab active:cursor-grabbing"
        @mousedown="onHeaderMouseDown"
      >
        <div class="flex min-w-0 items-center gap-1.5">
          <Button variant="ghost" size="icon-sm" title="返回" @click="goBack">
            <ChevronLeft class="h-4 w-4" />
          </Button>
          <BookOpen class="h-4 w-4 text-primary shrink-0" />
          <h2 class="truncate text-sm font-semibold tracking-tight">{{ book.name }}</h2>
        </div>

        <div class="flex items-center gap-0.5 shrink-0">
          <Button
            variant="ghost"
            size="icon-sm"
            data-act="wordbook-toggle-eye"
            :class="showDetails ? 'text-primary' : ''"
            :title="showDetails ? '折叠音标与释义' : '展开全部音标与释义'"
            @click="showDetails = !showDetails"
          >
            <Eye v-if="showDetails" class="h-3.5 w-3.5" />
            <EyeOff v-else class="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            data-act="wordbook-toggle-search"
            :class="searchOpen ? 'text-primary' : ''"
            title="查找单词"
            @click="toggleSearch"
          >
            <Search class="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon-sm" data-act="close-wordbook" @click="emit('close')">
            <X class="h-4 w-4" />
          </Button>
        </div>
      </div>

      <!-- 5 Official Status Tabs (§4.2) -->
      <div class="grid grid-cols-5 border-b border-contrast/[0.07] bg-toolbar px-2 pt-1">
        <button
          v-for="t in tabsMeta"
          :key="t.key"
          type="button"
          :data-wordbook-tab="t.key"
          class="flex flex-col items-center gap-0.5 border-b-2 pb-1.5 pt-1 text-center transition-colors cursor-pointer"
          :class="
            activeTab === t.key
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          "
          @click="switchTab(t.key)"
        >
          <span class="text-[11px] font-medium leading-tight">{{ t.label }}</span>
          <span class="font-mono text-[10px] tabular-nums opacity-80">{{ t.count }}</span>
        </button>
      </div>

      <!-- Optional Search Bar -->
      <div v-if="searchOpen" class="border-b border-line-soft px-3.5 py-2">
        <div class="lexis-search relative">
          <Search
            class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            v-model="searchQuery"
            placeholder="输入英文或中文释义查找单词…"
            class="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      <!-- Contextual Filter Bar (按单元筛选 / 按日期筛选) -->
      <div
        v-if="activeTab === 'all' || activeTab === 'unlearned'"
        class="flex items-center justify-between gap-2 border-b border-contrast/[0.05] px-3.5 py-1.5 text-[11px]"
      >
        <span class="text-muted-foreground">
          {{
            selectedUnitIds.length
              ? `已筛选 ${selectedUnitIds.length} 个单元 · 共 ${currentFilteredWordIds.length} 词`
              : `按 Lesson 分组 · 共 ${displayGroups.length} 单元`
          }}
        </span>
        <div class="flex items-center gap-1">
          <Button
            v-if="selectedUnitIds.length"
            variant="ghost"
            size="xs"
            class="h-6 px-1.5 text-[10.5px]"
            @click="clearUnitFilter"
          >
            清除
          </Button>
          <Button
            variant="outline"
            size="xs"
            class="h-6 gap-1 px-2 text-[10.5px]"
            data-act="wordbook-unit-filter"
            @click="unitFilterOpen = true"
          >
            <Filter class="h-3 w-3 text-primary" />
            按单元筛选
          </Button>
        </div>
      </div>

      <div
        v-else-if="activeTab === 'reviewing' && availableReviewDates.length"
        class="flex items-center gap-1 overflow-x-auto border-b border-contrast/[0.05] px-3.5 py-1.5"
      >
        <CalendarDays class="mr-0.5 h-3.5 w-3.5 text-primary shrink-0" />
        <Button
          :variant="dateFilter === 'all' ? 'default' : 'outline'"
          size="xs"
          class="h-6 px-2 text-[10.5px] shrink-0"
          @click="dateFilter = 'all'"
        >
          全部日期
        </Button>
        <Button
          v-for="dt in availableReviewDates"
          :key="dt"
          :variant="dateFilter === dt ? 'default' : 'outline'"
          size="xs"
          class="h-6 px-2 text-[10.5px] shrink-0"
          @click="dateFilter = dt"
        >
          {{ dt }}
        </Button>
      </div>

      <!-- Word List Body -->
      <div class="lexis-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <!-- Empty states matching docs/FEATURES.md §4.2 -->
        <div
          v-if="displayGroups.length === 0"
          class="flex h-full flex-col items-center justify-center px-6 text-center"
        >
          <template v-if="activeTab === 'mastered'">
            <div class="text-sm font-semibold text-foreground/90">还没有完成复习的单词</div>
            <p class="mt-2 text-xs leading-relaxed text-muted-foreground">
              通过多轮复习达到掌握标准后，系统自动判断单词为复习完成，不再安排复习
            </p>
          </template>
          <template v-else-if="activeTab === 'known'">
            <div class="text-sm font-semibold text-foreground/90">还没有标为熟词的单词</div>
            <p class="mt-2 text-xs leading-relaxed text-muted-foreground">
              学习时点击「熟」标熟单词，标熟后不再安排学习与复习
            </p>
          </template>
          <template v-else>
            <div class="text-xs text-muted-foreground">当前筛选条件下暂无单词</div>
          </template>
        </div>

        <!-- Grouped Lesson / Date Lists -->
        <div v-else class="space-y-2">
          <div
            v-for="group in displayGroups"
            :key="group.key"
            class="lexis-word-group overflow-hidden rounded-xl border border-line-soft bg-contrast/[0.02]"
          >
            <!-- Group Header -->
            <button
              type="button"
              class="flex w-full items-center justify-between bg-contrast/[0.03] px-3 py-2 text-left text-xs transition-colors hover:bg-contrast/[0.05] cursor-pointer"
              @click="toggleGroup(group.key)"
            >
              <div class="flex items-center gap-1.5">
                <ChevronDown
                  v-if="isGroupExpanded(group.key)"
                  class="h-3.5 w-3.5 text-muted-foreground"
                />
                <ChevronRight v-else class="h-3.5 w-3.5 text-muted-foreground" />
                <span class="font-semibold text-foreground/95">{{ group.title }}</span>
              </div>
              <Badge variant="secondary" class="font-mono text-[10px]">
                {{ group.words.length }} 词
              </Badge>
            </button>

            <!-- Words in Group -->
            <div v-if="isGroupExpanded(group.key)" class="divide-y divide-contrast/[0.05]">
              <div
                v-for="w in group.words"
                :key="w.id"
                class="lexis-word-row px-3 py-2 transition-colors hover:bg-contrast/[0.03]"
              >
                <div class="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-baseline gap-2 text-left cursor-pointer"
                    :aria-expanded="isRowExpanded(w.id)"
                    @click="toggleWordRow(w)"
                  >
                    <span class="text-[13.5px] font-semibold text-foreground">{{ w.w }}</span>
                    <span
                      v-if="isRowExpanded(w.id)"
                      class="font-mono text-[11px] text-muted-foreground"
                    >
                      /{{ accent === 'UK' ? w.uk || w.us : w.us || w.uk }}/
                    </span>
                  </button>

                  <div class="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      class="rounded-md p-1 text-muted-foreground hover:bg-contrast/[0.06] hover:text-primary cursor-pointer"
                      title="播放发音"
                      @click="audio.playWord(w, accent)"
                    >
                      <Volume2 class="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      class="rounded-md p-1 transition-colors hover:bg-contrast/[0.06] cursor-pointer"
                      :class="
                        isFav(w.id) ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
                      "
                      title="收藏单词"
                      @click="emit('toggleFav', w.id)"
                    >
                      <Star class="h-3.5 w-3.5" :class="isFav(w.id) ? 'fill-primary' : ''" />
                    </button>
                  </div>
                </div>

                <!-- Expanded senses (§4.3) -->
                <div v-if="isRowExpanded(w.id) && w.senses?.length" class="mt-1 space-y-0.5 pl-0.5">
                  <div
                    v-for="(s, idx) in w.senses.slice(0, 2)"
                    :key="idx"
                    class="flex items-baseline gap-1.5 text-[11.5px] leading-snug text-muted-foreground"
                  >
                    <span
                      v-if="s.p"
                      class="font-serif text-[10.5px] italic text-primary/90 shrink-0"
                    >
                      {{ s.p }}
                    </span>
                    <span class="truncate">{{ s.i }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Bottom Floating Toolbar (§4.4) -->
      <div
        class="flex items-center justify-between gap-2 border-t border-line bg-well px-3.5 py-2.5"
      >
        <span class="font-mono text-[11px] text-muted-foreground tabular-nums">
          当前 {{ currentFilteredWordIds.length }} 词
        </span>
        <div class="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            class="h-8 gap-1 px-2.5 text-xs"
            :disabled="currentFilteredWordIds.length === 0 || exportingPdf"
            data-act="wordbook-export-pdf"
            title="导出当前词表为可打印 A4 单词默写纸（PDF + 可选参考答案）"
            @click="openPdfSheet"
          >
            <FileDown class="h-3.5 w-3.5 text-emerald-400" />
            {{ exportingPdf ? '导出中…' : '默写纸' }}
          </Button>
          <Button
            variant="outline"
            size="sm"
            class="h-8 gap-1 px-2.5 text-xs"
            :disabled="currentFilteredWordIds.length === 0"
            data-act="wordbook-to-walkman"
            @click="launchWalkman"
          >
            <Headphones class="h-3.5 w-3.5 text-primary" />
            随身听
          </Button>
          <Button
            variant="default"
            size="sm"
            class="h-8 gap-1 px-2.5 text-xs"
            :disabled="currentFilteredWordIds.length === 0"
            data-act="wordbook-to-dictation"
            @click="launchDictation"
          >
            <PenTool class="h-3.5 w-3.5" />
            听写
          </Button>
        </div>
      </div>
      <!-- Printable PDF Worksheet Options Sheet -->
      <div
        v-if="pdfSheetOpen"
        class="absolute inset-0 z-30 flex flex-col justify-end bg-scrim backdrop-blur-[1px]"
        @click.self="pdfSheetOpen = false"
      >
        <div
          data-sheet="wordbook-pdf-options"
          class="space-y-3 rounded-t-2xl border-t border-contrast/15 bg-sheet dark:bg-[#151822] p-4 shadow-2xl"
        >
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <FileDown class="h-3.5 w-3.5 text-emerald-400" />
              导出 A4 单词默写纸（PDF）
            </span>
            <Button variant="ghost" size="icon-sm" @click="pdfSheetOpen = false">
              <X class="h-3.5 w-3.5" />
            </Button>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>导出词数（当前筛选共 {{ currentFilteredWordIds.length }} 词）</span>
              <span class="font-mono text-[10.5px] text-primary">预计 {{ pdfExportCount }} 词</span>
            </div>
            <div class="grid grid-cols-4 gap-1.5">
              <button
                v-for="n in [50, 100, 200, 0]"
                :key="n"
                type="button"
                :data-pdf-limit="n"
                class="rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer"
                :class="
                  pdfLimit === n
                    ? 'border-primary/50 bg-primary/18 text-primary'
                    : 'border-contrast/10 bg-surface text-muted-foreground hover:text-foreground'
                "
                @click="pdfLimit = n"
              >
                {{ n === 0 ? `全部` : `${n} 词` }}
              </button>
            </div>
          </div>

          <Card class="divide-y divide-line-soft overflow-hidden">
            <div class="flex items-center justify-between px-3 py-2">
              <div>
                <div class="text-xs font-medium text-foreground">显示音标提示</div>
                <div class="text-[10px] text-muted-foreground">
                  关闭时仅显示中文释义，避免音标剧透拼写
                </div>
              </div>
              <Switch
                data-act="pdf-toggle-phonetics"
                :model-value="pdfShowPhonetics"
                @update:model-value="(v) => (pdfShowPhonetics = !!v)"
              />
            </div>

            <div class="flex items-center justify-between px-3 py-2">
              <div class="text-xs font-medium text-foreground">随机打乱题目顺序</div>
              <Switch
                data-act="pdf-toggle-shuffle"
                :model-value="pdfShuffle"
                @update:model-value="(v) => (pdfShuffle = !!v)"
              />
            </div>

            <div class="flex items-center justify-between px-3 py-2">
              <div class="text-xs font-medium text-foreground">末尾附带参考答案页</div>
              <Switch
                data-act="pdf-toggle-answers"
                :model-value="pdfIncludeAnswers"
                @update:model-value="(v) => (pdfIncludeAnswers = !!v)"
              />
            </div>

            <div
              v-if="pdfRawMissingCount > 0 && !ecdictInstalled"
              class="flex items-center justify-between px-3 py-2"
            >
              <div>
                <div class="text-xs font-medium text-foreground">仅导出已缓存释义的词</div>
                <div class="text-[10px] text-muted-foreground">
                  跳过尚未缓存释义的词，避免打印空白项
                </div>
              </div>
              <Switch
                data-act="pdf-toggle-skip-empty"
                :model-value="pdfSkipEmpty"
                @update:model-value="(v) => (pdfSkipEmpty = !!v)"
              />
            </div>
          </Card>

          <p
            v-if="pdfMissingMeaningCount > 0 && ecdictInstalled"
            class="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.08] px-2.5 py-1.5 text-[10.5px] leading-relaxed text-emerald-300"
          >
            当前选中含 {{ pdfMissingMeaningCount }} 个未缓存词，导出时将自动用本地离线 ECDICT
            补全中文释义与音标。
          </p>
          <p
            v-else-if="pdfMissingMeaningCount > 0 && !pdfSkipEmpty"
            class="rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-2.5 py-1.5 text-[10.5px] leading-relaxed text-amber-300"
          >
            有 {{ pdfMissingMeaningCount }} 个云端词尚未缓存释义（会显示为空白）。建议先到「设置 →
            偏好」安装离线 ECDICT 自动补全，或开启上方「仅导出已缓存释义的词」。
          </p>

          <Button
            variant="default"
            size="sm"
            class="w-full"
            data-act="wordbook-confirm-pdf"
            :disabled="exportingPdf || pdfExportCount === 0"
            @click="confirmExportPdf"
          >
            <FileDown class="h-3.5 w-3.5" />
            {{ exportingPdf ? '正在排版生成 PDF…' : `导出 ${pdfExportCount} 词默写纸 PDF` }}
          </Button>
        </div>
      </div>
    </template>
  </div>
</template>
