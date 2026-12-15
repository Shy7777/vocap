<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from '@lucide/vue'
import type { ChapterItem, WordItem } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Badge } from '@renderer/components/ui/badge'
import { Input } from '@renderer/components/ui/input'
import { useWindowDrag } from '@renderer/composables/useWindowDrag'

const props = withDefaults(
  defineProps<{
    chapters: ChapterItem[]
    words: WordItem[]
    allowedWordIds?: Set<number>
    initialSelectedIds?: number[]
    title?: string
    confirmText?: string
    showClose?: boolean
  }>(),
  {
    allowedWordIds: undefined,
    initialSelectedIds: () => [],
    title: '按单元筛选',
    confirmText: '确定',
    showClose: true
  }
)

const emit = defineEmits<{
  cancel: []
  close: []
  confirm: [wordIds: number[], chapterIds: number[]]
}>()

const query = ref('')
const { onHeaderMouseDown } = useWindowDrag()
const selectedChapters = ref<Set<number>>(new Set(props.initialSelectedIds))
const expandedChapters = ref<Set<number>>(new Set())

const wordById = computed(() => {
  const m = new Map<number, WordItem>()
  for (const w of props.words) m.set(w.id, w)
  return m
})

interface ChapterEntry {
  id: number
  name: string
  wordIds: number[]
  wordItems: WordItem[]
}

const chapterEntries = computed<ChapterEntry[]>(() => {
  const allowed = props.allowedWordIds
  const list: ChapterEntry[] = []
  for (const ch of props.chapters) {
    const ids = allowed ? ch.words.filter((id) => allowed.has(id)) : ch.words
    if (!ids.length) continue
    const items = ids.map((id) => wordById.value.get(id)).filter((w): w is WordItem => !!w)
    list.push({
      id: ch.id,
      name: ch.name,
      wordIds: ids,
      wordItems: items
    })
  }
  return list
})

const filteredChapters = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return chapterEntries.value
  return chapterEntries.value.filter((ch) => {
    if (ch.name.toLowerCase().includes(q) || String(ch.id).includes(q)) return true
    return ch.wordItems.some((w) => w.w.toLowerCase().includes(q))
  })
})

const selectedWordIds = computed<number[]>(() => {
  const seen = new Set<number>()
  const result: number[] = []
  for (const ch of chapterEntries.value) {
    if (!selectedChapters.value.has(ch.id)) continue
    for (const id of ch.wordIds) {
      if (!seen.has(id)) {
        seen.add(id)
        result.push(id)
      }
    }
  }
  return result
})

const allSelected = computed(
  () =>
    filteredChapters.value.length > 0 &&
    filteredChapters.value.every((ch) => selectedChapters.value.has(ch.id))
)

function toggleChapter(id: number): void {
  const next = new Set(selectedChapters.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedChapters.value = next
}

function toggleExpand(id: number): void {
  const next = new Set(expandedChapters.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedChapters.value = next
}

function toggleSelectAll(): void {
  const next = new Set(selectedChapters.value)
  if (allSelected.value) {
    for (const ch of filteredChapters.value) next.delete(ch.id)
  } else {
    for (const ch of filteredChapters.value) next.add(ch.id)
  }
  selectedChapters.value = next
}

function confirmSelection(): void {
  if (!selectedWordIds.value.length) return
  emit('confirm', selectedWordIds.value, Array.from(selectedChapters.value))
}
</script>

<template>
  <div class="flex h-full flex-col overflow-hidden">
    <!-- Header -->
    <div
      class="lexis-topbar flex items-center justify-between border-b border-line px-3.5 py-3 cursor-grab active:cursor-grabbing"
      @mousedown="onHeaderMouseDown"
    >
      <div class="flex min-w-0 items-center gap-1.5">
        <Button variant="ghost" size="icon-sm" title="返回" @click="emit('cancel')">
          <ChevronLeft class="h-4 w-4" />
        </Button>
        <h2 class="truncate text-sm font-semibold tracking-tight">{{ title }}</h2>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <Badge variant="secondary" class="font-mono text-[10.5px] tabular-nums">
          已选 {{ selectedWordIds.length }} 词
        </Badge>
        <Button
          variant="ghost"
          size="xs"
          class="text-primary hover:text-primary"
          data-act="lesson-select-all"
          @click="toggleSelectAll"
        >
          {{ allSelected ? '清空' : '全选' }}
        </Button>
        <Button v-if="showClose" variant="ghost" size="icon-sm" @click="emit('close')">
          <X class="h-4 w-4" />
        </Button>
      </div>
    </div>

    <!-- Search bar -->
    <div class="border-b border-line-soft px-4 py-2">
      <div class="relative">
        <Search
          class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          v-model="query"
          placeholder="搜索 Lesson 编号或包含的单词…"
          class="h-8 pl-8 text-xs"
        />
      </div>
    </div>

    <!-- Chapters list -->
    <div
      class="lexis-scroll min-h-0 flex-1 divide-y divide-contrast/[0.05] overflow-y-auto px-3 py-1"
    >
      <div v-for="ch in filteredChapters" :key="ch.id" class="py-1.5">
        <div
          class="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 hover:bg-item-hover"
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
            :data-lesson-id="ch.id"
            @click="toggleChapter(ch.id)"
          >
            <span
              class="flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors"
              :class="
                selectedChapters.has(ch.id)
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-contrast/25 bg-contrast/[0.03]'
              "
            >
              <Check v-if="selectedChapters.has(ch.id)" class="h-3 w-3 stroke-[3]" />
            </span>
            <span class="text-[13px] font-medium text-foreground">{{ ch.name }}</span>
            <span class="font-mono text-[11px] text-muted-foreground"
              >{{ ch.wordIds.length }} 词</span
            >
          </button>

          <button
            type="button"
            class="flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] text-muted-foreground hover:bg-contrast/[0.06] hover:text-foreground cursor-pointer"
            :title="expandedChapters.has(ch.id) ? '收起单词' : '展开查看单词'"
            @click="toggleExpand(ch.id)"
          >
            <span>词表</span>
            <ChevronDown v-if="expandedChapters.has(ch.id)" class="h-3.5 w-3.5" />
            <ChevronRight v-else class="h-3.5 w-3.5" />
          </button>
        </div>

        <!-- Expandable word preview -->
        <div
          v-if="expandedChapters.has(ch.id)"
          class="mt-1 ml-7 flex flex-wrap gap-1.5 rounded-lg border border-line-soft bg-contrast/[0.025] p-2"
        >
          <span
            v-for="w in ch.wordItems"
            :key="w.id"
            class="rounded-md bg-contrast/[0.06] px-1.5 py-0.5 text-[11px] text-foreground/88"
            :title="w.senses?.[0]?.i || ''"
          >
            {{ w.w }}
          </span>
        </div>
      </div>

      <div v-if="!filteredChapters.length" class="py-12 text-center text-xs text-muted-foreground">
        没有匹配的单元
      </div>
    </div>

    <!-- Footer CTA -->
    <div class="flex items-center justify-between gap-3 border-t border-line bg-well px-4 py-3">
      <div class="text-[11px] text-muted-foreground">
        已选
        <span class="font-mono font-semibold text-foreground">{{ selectedChapters.size }}</span>
        个单元 ·
        <span class="font-mono font-semibold text-primary">{{ selectedWordIds.length }}</span> 词
      </div>
      <Button
        variant="default"
        size="sm"
        class="min-w-[110px]"
        :disabled="selectedWordIds.length === 0"
        data-act="lesson-confirm"
        @click="confirmSelection"
      >
        {{ confirmText }}
      </Button>
    </div>
  </div>
</template>
