<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Film,
  Headphones,
  ListMusic,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Star,
  Volume2,
  X
} from '@lucide/vue'
import type { AccentType, DictLookupResult, WalkmanConfig, WalkmanMode } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Badge } from '@renderer/components/ui/badge'
import { Card } from '@renderer/components/ui/card'
import { Switch } from '@renderer/components/ui/switch'
import { useAudio } from '@renderer/composables/useAudio'
import {
  WALKMAN_MODE_META,
  type WalkmanController,
  type WalkmanSource
} from '@renderer/composables/useWalkman'
import { useWindowDrag } from '@renderer/composables/useWindowDrag'
import { tokenizeSentence } from '@renderer/utils/syllables'
import VinylDisc from './VinylDisc.vue'
import WordLookupPopover from './WordLookupPopover.vue'

const props = withDefaults(
  defineProps<{
    walkman: WalkmanController
    registerEscHandler: (fn: () => boolean) => () => void
    showBack?: boolean
    openSettingsOnMount?: boolean
  }>(),
  {
    showBack: false,
    openSettingsOnMount: false
  }
)

const emit = defineEmits<{
  minimize: []
  exitBack: []
  exitClose: []
  updateConfig: [partial: Partial<WalkmanConfig>]
  toggleFav: [id: number]
}>()

const { onHeaderMouseDown } = useWindowDrag()
const audio = useAudio()

const lookedUp = ref<DictLookupResult | null>(null)
const lookupLoading = ref(false)
const selectedToken = ref<string | null>(null)

function closeLookup(): void {
  lookedUp.value = null
  lookupLoading.value = false
  selectedToken.value = null
}

async function onClickExampleWord(raw: string): Promise<void> {
  const clean = raw.trim()
  if (!clean) return
  const low = clean.toLowerCase()
  if (isPlaying.value) {
    props.walkman.stopPlayback()
  }
  selectedToken.value = low
  lookedUp.value = { query: clean, word: clean, us: '', uk: '', senses: [] }
  lookupLoading.value = true
  void audio.speak(clean, accent.value, `wm-tap:${low}`)
  try {
    const hit = await window.api.lookupWord(clean)
    if (selectedToken.value !== low) return
    if (hit) lookedUp.value = hit
  } finally {
    if (selectedToken.value === low) lookupLoading.value = false
  }
}

function speakLookedUp(
  text: string,
  key: string,
  lemma?: string,
  accentOverride?: AccentType
): void {
  if (isPlaying.value) {
    props.walkman.stopPlayback()
  }
  void audio.speak(text, accentOverride || accent.value, key, lemma)
}

const activeSubPanel = ref<'none' | 'settings' | 'playlist' | 'timer'>(
  props.openSettingsOnMount && !props.walkman.isPlaying.value ? 'settings' : 'none'
)

const config = computed(() => props.walkman.config.value)
const activeWord = computed(() => props.walkman.activeWord.value)
const mainExample = computed(() => props.walkman.mainExample.value)
const playlist = computed(() => props.walkman.playlist.value)
const index = computed(() => props.walkman.index.value)
const isPlaying = computed(() => props.walkman.isPlaying.value)
const blindMode = computed(() => props.walkman.blindMode.value)
const stage = computed(() => props.walkman.stage.value)
const activeLetterIdx = computed(() => props.walkman.activeLetterIdx.value)
const wordChars = computed(() => props.walkman.wordChars.value)
const syllableText = computed(() => props.walkman.syllableText.value)
const isFav = computed(() => props.walkman.isFav.value)
const accent = computed(() => props.walkman.accent.value)
const source = computed(() => props.walkman.source.value)
const customTitle = computed(() => props.walkman.customTitle.value)
const timerMinutes = computed(() => props.walkman.timerMinutes.value)
const timerRemainLabel = computed(() => props.walkman.timerRemainLabel.value)
const pipelineSteps = computed(() => props.walkman.pipelineSteps.value)
const stageLabel = computed(() => props.walkman.stageLabel.value)

function toggleSubPanel(panel: 'settings' | 'playlist' | 'timer'): void {
  activeSubPanel.value = activeSubPanel.value === panel ? 'none' : panel
}

function closeSubPanel(): void {
  activeSubPanel.value = 'none'
}

function switchMode(m: WalkmanMode): void {
  if (config.value.mode === m) return
  emit('updateConfig', { mode: m })
}

function selectSource(next: WalkmanSource): void {
  props.walkman.selectSource(next)
}

function togglePlay(): void {
  props.walkman.togglePlay()
}

function step(delta: number): void {
  props.walkman.step(delta)
}

function jumpTo(i: number): void {
  props.walkman.jumpTo(i)
  activeSubPanel.value = 'none'
}

function toggleBlind(): void {
  props.walkman.toggleBlindMode()
}

function setSleepTimer(mins: number): void {
  props.walkman.setSleepTimer(mins)
  activeSubPanel.value = 'none'
}

function applySettingsAndPlay(): void {
  activeSubPanel.value = 'none'
  if (!isPlaying.value) {
    props.walkman.startPlayback()
  }
}

function handleWalkmanKeydown(ev: KeyboardEvent): void {
  const tag = (ev.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return

  if (ev.code === 'Space') {
    ev.preventDefault()
    togglePlay()
  } else if (ev.key === 'ArrowRight') {
    ev.preventDefault()
    step(1)
  } else if (ev.key === 'ArrowLeft') {
    ev.preventDefault()
    step(-1)
  } else if (ev.key.toLowerCase() === 'v') {
    ev.preventDefault()
    toggleBlind()
  } else if (ev.key === '1') {
    switchMode('basic')
  } else if (ev.key === '2') {
    switchMode('advanced')
  } else if (ev.key === '3') {
    switchMode('fast')
  }
}

watch(
  () => activeWord.value?.id,
  () => {
    closeLookup()
  }
)

let unregisterEsc: (() => void) | null = null

onMounted(() => {
  // Layered Esc: close lookup popover or sub-panel first; otherwise shrink cleanly to Walkman floating capsule (never kills audio!)
  unregisterEsc = props.registerEscHandler(() => {
    if (lookedUp.value) {
      closeLookup()
      return true
    }
    if (activeSubPanel.value !== 'none') {
      activeSubPanel.value = 'none'
      return true
    }
    emit('minimize')
    return true
  })
  window.addEventListener('keydown', handleWalkmanKeydown)
})

onUnmounted(() => {
  unregisterEsc?.()
  window.removeEventListener('keydown', handleWalkmanKeydown)
})
</script>

<template>
  <div class="lexis-drawer-surface fixed inset-0 z-30 flex flex-col overflow-hidden rounded-[22px]">
    <!-- Header (draggable empty area) -->
    <div
      class="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2.5 cursor-grab active:cursor-grabbing"
      @mousedown="onHeaderMouseDown"
    >
      <div class="flex min-w-0 items-center gap-1.5">
        <Button
          variant="ghost"
          size="icon-sm"
          title="停止并返回"
          data-act="walkman-back"
          @click="emit('exitBack')"
        >
          <ChevronLeft class="h-4 w-4" />
        </Button>
        <Headphones class="h-4 w-4 text-primary shrink-0" />
        <h2 class="truncate text-sm font-semibold tracking-tight">
          {{ source === 'custom' && customTitle ? customTitle : '随身听' }}
        </h2>
        <Badge v-if="playlist.length" variant="secondary" class="font-mono tabular-nums shrink-0">
          {{ index + 1 }}/{{ playlist.length }}
        </Badge>
      </div>

      <div class="flex items-center gap-0.5 shrink-0">
        <Button
          variant="ghost"
          size="icon-sm"
          :class="timerMinutes > 0 ? 'text-primary' : ''"
          title="定时关闭"
          @click="toggleSubPanel('timer')"
        >
          <Moon class="h-3.5 w-3.5" />
        </Button>
        <span
          v-if="timerRemainLabel"
          class="font-mono text-[10px] text-primary -ml-0.5 mr-0.5 tabular-nums"
        >
          {{ timerRemainLabel }}
        </span>
        <Button
          v-if="activeWord"
          variant="ghost"
          size="icon-sm"
          :class="isFav ? 'text-primary' : ''"
          title="收藏单词"
          @click="emit('toggleFav', activeWord.id)"
        >
          <Star class="h-3.5 w-3.5" :class="isFav ? 'fill-primary' : ''" />
        </Button>
        <Button
          variant="soft"
          size="icon-sm"
          data-act="walkman-minimize"
          title="收起为随身听悬浮条（后台继续播放 · Esc）"
          @click="emit('minimize')"
        >
          <ChevronDown class="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          data-act="close-walkman"
          title="停止并关闭随身听"
          @click="emit('exitClose')"
        >
          <X class="h-4 w-4" />
        </Button>
      </div>
    </div>

    <!-- Playlist source bar (when not custom) -->
    <div
      v-if="source !== 'custom'"
      class="flex flex-wrap items-center gap-1 border-b border-white/[0.05] px-4 py-1.5"
    >
      <Button
        :variant="source === 'today' ? 'default' : 'outline'"
        size="xs"
        :disabled="walkman.todayList.value.length === 0"
        @click="selectSource('today')"
      >
        今日已学 {{ walkman.todayList.value.length }}
      </Button>
      <Button
        :variant="source === 'review' ? 'default' : 'outline'"
        size="xs"
        :disabled="walkman.reviewList.value.length === 0"
        @click="selectSource('review')"
      >
        今日复习 {{ walkman.reviewList.value.length }}
      </Button>
      <Button
        :variant="source === 'preview' ? 'default' : 'outline'"
        size="xs"
        @click="selectSource('preview')"
      >
        预习 {{ walkman.previewList.value.length }}
      </Button>
      <Button
        :variant="source === 'learned' ? 'default' : 'outline'"
        size="xs"
        :disabled="walkman.learnedList.value.length === 0"
        @click="selectSource('learned')"
      >
        全部已学 {{ walkman.learnedList.value.length }}
      </Button>
    </div>

    <!-- Direct 3-Mode Segmented Switcher (instant switch, live restarts current word if playing) -->
    <div class="border-b border-white/[0.06] bg-black/15 px-4 py-2 space-y-1.5">
      <div
        class="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.04] p-0.5 border border-white/[0.06]"
      >
        <button
          v-for="m in ['basic', 'advanced', 'fast'] as WalkmanMode[]"
          :key="m"
          type="button"
          :data-wm-mode="m"
          class="rounded-[9px] px-2 py-1 text-center text-[11.5px] font-medium transition-all cursor-pointer"
          :class="
            config.mode === m
              ? 'bg-primary text-primary-foreground shadow-xs font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          "
          @click="switchMode(m)"
        >
          {{ WALKMAN_MODE_META[m].title }}
        </button>
      </div>

      <!-- Live playback pipeline strip -->
      <div class="flex items-center justify-between gap-2 text-[10.5px]">
        <div class="flex min-w-0 flex-wrap items-center gap-1">
          <template v-for="(st, idx) in pipelineSteps" :key="st.key">
            <span
              class="rounded px-1.5 py-0.5 transition-colors"
              :class="
                st.active
                  ? 'bg-primary/20 text-primary font-semibold'
                  : 'bg-white/[0.04] text-muted-foreground'
              "
            >
              {{ st.label }}
            </span>
            <ChevronRight
              v-if="idx < pipelineSteps.length - 1"
              class="h-2.5 w-2.5 text-white/25 shrink-0"
            />
          </template>
        </div>

        <button
          type="button"
          class="shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] text-primary/90 hover:bg-primary/15 cursor-pointer"
          data-act="walkman-open-tuning"
          @click="toggleSubPanel('settings')"
        >
          细项设置
        </button>
      </div>
    </div>

    <!-- Main Stage -->
    <div class="relative min-h-0 flex-1 overflow-hidden">
      <div class="lexis-scroll h-full space-y-3 overflow-y-auto px-4 py-3">
        <template v-if="activeWord">
          <!-- Status badge -->
          <div class="flex items-center justify-between gap-2">
            <Badge
              :variant="isPlaying ? 'default' : 'outline'"
              class="gap-1.5 px-2 py-0.5 text-[11px]"
            >
              <Volume2 class="h-3 w-3" :class="isPlaying ? 'animate-pulse' : ''" />
              {{ stageLabel }}
            </Badge>
            <span class="text-[10.5px] text-muted-foreground">
              Space 播停 · ←→ 切词 · ▾ 缩为悬浮条
            </span>
          </div>

          <!-- Blind mode: spinning vinyl record (only listen) -->
          <VinylDisc
            v-if="blindMode"
            :playing="isPlaying"
            subtitle="盲听模式 · 按 V 或点右下角眼睛显示单词"
          />

          <!-- Visible word + senses + example stage -->
          <template v-else>
            <Card
              class="px-4 py-3.5 transition-all"
              :class="
                stage === 'normal' || stage === 'slow' || stage === 'spell' || stage === 'repeat'
                  ? 'border-primary/45 bg-primary/[0.08]'
                  : ''
              "
            >
              <div class="flex flex-wrap items-baseline gap-x-2">
                <div
                  class="flex flex-wrap items-baseline gap-0.5 text-[28px] font-bold tracking-tight"
                >
                  <span
                    v-for="(ch, i) in wordChars"
                    :key="i"
                    class="transition-all duration-150"
                    :class="
                      stage === 'spell' && activeLetterIdx === i
                        ? 'scale-110 text-primary drop-shadow-[0_0_8px_rgba(255,159,46,0.85)]'
                        : stage === 'spell' && activeLetterIdx > i
                          ? 'text-primary/80'
                          : stage === 'normal' || stage === 'slow' || stage === 'repeat'
                            ? 'text-primary'
                            : 'text-foreground'
                    "
                  >
                    {{ ch }}
                  </span>
                </div>
                <span v-if="syllableText" class="text-xs tracking-wider text-muted-foreground/70">
                  {{ syllableText }}
                </span>
              </div>

              <div class="mt-1.5 flex items-center justify-between">
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] text-primary cursor-pointer"
                  @click="walkman.playActiveWordOnce()"
                >
                  <span>{{ accent === 'UK' ? '英' : '美' }}</span>
                  <span class="font-mono">
                    /{{
                      accent === 'UK'
                        ? activeWord.uk || activeWord.us
                        : activeWord.us || activeWord.uk
                    }}/
                  </span>
                  <Volume2 class="h-3 w-3" />
                </button>
                <span
                  v-if="
                    (config.mode === 'basic' && config.baseSpell) ||
                    (config.mode === 'advanced' && config.advSpell)
                  "
                  class="font-mono text-[10.5px] tracking-[0.18em] text-muted-foreground"
                >
                  {{ wordChars.filter((c) => /[a-zA-Z]/.test(c)).join('·') }}
                </span>
              </div>
            </Card>

            <!-- Senses -->
            <Card
              class="space-y-1 px-3.5 py-2.5 transition-all"
              :class="stage === 'meaning' ? 'border-primary/45 bg-primary/[0.09]' : ''"
            >
              <div
                v-for="(s, idx) in (activeWord.senses || []).slice(0, 3)"
                :key="idx"
                class="flex items-baseline gap-2 text-[13px] leading-relaxed"
              >
                <span v-if="s.p" class="font-serif text-[11px] italic text-primary shrink-0">
                  {{ s.p }}
                </span>
                <span class="text-foreground/92">{{ s.i }}</span>
              </div>
            </Card>

            <!-- Example card (shown in basic & advanced; hidden in fast mode for clean focus) -->
            <Card
              v-if="mainExample && config.mode !== 'fast'"
              class="px-3.5 py-3 transition-all"
              :class="
                stage === 'example' || stage === 'example-slow' || stage === 'example-zh'
                  ? 'border-primary/45 bg-primary/[0.09]'
                  : ''
              "
            >
              <div class="mb-1 flex items-center justify-between text-[10.5px] text-primary/90">
                <span class="inline-flex items-center gap-1 font-medium">
                  <Film class="h-3 w-3" />
                  来自 {{ mainExample.b || '原声例句' }}
                </span>
                <button
                  type="button"
                  class="rounded-full p-1 text-primary hover:bg-primary/15 cursor-pointer"
                  @click="walkman.playMainExampleOnce()"
                >
                  <Volume2 class="h-3.5 w-3.5" />
                </button>
              </div>
              <p class="text-[13px] leading-relaxed text-foreground/95">
                <template
                  v-for="(tok, sIdx) in tokenizeSentence(mainExample.e, activeWord.w)"
                  :key="sIdx"
                >
                  <span
                    v-if="tok.isWord"
                    class="rounded px-0.5 -mx-0.5 transition-colors cursor-pointer hover:bg-primary/20 hover:text-primary"
                    :class="[
                      tok.isTarget ? 'font-semibold text-primary' : '',
                      selectedToken === tok.text.toLowerCase()
                        ? 'bg-primary/25 text-primary underline decoration-primary/70 underline-offset-2'
                        : ''
                    ]"
                    title="点击查词并播放发音"
                    @click.stop="onClickExampleWord(tok.text)"
                  >
                    {{ tok.text }}
                  </span>
                  <span v-else>{{ tok.text }}</span>
                </template>
              </p>
              <p v-if="mainExample.c" class="mt-1 text-xs text-muted-foreground">
                {{ mainExample.c }}
              </p>
            </Card>

            <WordLookupPopover
              :looked-up="lookedUp"
              :loading="lookupLoading"
              @close="closeLookup"
              @speak="speakLookedUp"
            />
          </template>
        </template>

        <div v-else class="py-12 text-center text-xs text-muted-foreground">
          当前分组暂无可播放单词
        </div>
      </div>
    </div>

    <!-- Bottom Official Transport Bar -->
    <div
      class="flex items-center justify-between border-t border-white/[0.08] bg-black/25 px-4 py-2.5"
    >
      <Button
        variant="ghost"
        size="icon"
        :class="activeSubPanel === 'playlist' ? 'text-primary' : ''"
        title="播放列表"
        @click="toggleSubPanel('playlist')"
      >
        <ListMusic class="h-4 w-4" />
      </Button>

      <div class="flex items-center gap-3">
        <Button variant="ghost" size="icon" title="上一词 (←)" @click="step(-1)">
          <SkipBack class="h-4 w-4" />
        </Button>
        <Button
          variant="default"
          size="lg"
          data-act="walkman-play"
          class="h-10 w-10 rounded-full p-0 shadow-md"
          :title="isPlaying ? '暂停 (Space)' : '播放 (Space)'"
          @click="togglePlay"
        >
          <Pause v-if="isPlaying" class="h-4 w-4 fill-current" />
          <Play v-else class="h-4 w-4 translate-x-0.5 fill-current" />
        </Button>
        <Button variant="ghost" size="icon" title="下一词 (→)" @click="step(1)">
          <SkipForward class="h-4 w-4" />
        </Button>
      </div>

      <div class="flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="icon"
          data-act="walkman-blind"
          :class="blindMode ? 'text-primary' : ''"
          :title="blindMode ? '显示单词文字 (V)' : '盲听（隐藏文字 · V）'"
          @click="toggleBlind"
        >
          <Eye v-if="blindMode" class="h-4 w-4" />
          <EyeOff v-else class="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          data-act="walkman-settings"
          :class="activeSubPanel === 'settings' ? 'text-primary' : ''"
          title="播放模式与细项设置"
          @click="toggleSubPanel('settings')"
        >
          <SlidersHorizontal class="h-4 w-4" />
        </Button>
      </div>
    </div>

    <!-- Full-drawer Modal Backdrop for Sub-panels (blocks competing bottom Play button + click-outside closes) -->
    <div
      v-if="activeSubPanel !== 'none'"
      class="absolute inset-0 z-40 flex flex-col justify-end bg-black/55 backdrop-blur-[1.5px]"
      data-act="walkman-backdrop"
      @click.self="closeSubPanel"
    >
      <!-- Sub-panel: Play Settings Sheet -->
      <div
        v-if="activeSubPanel === 'settings'"
        class="max-h-[82%] overflow-y-auto lexis-scroll rounded-t-2xl border-t border-white/15 bg-[#14161e] p-4 shadow-2xl space-y-3"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold text-foreground">随身听播放设置</span>
          <Button variant="ghost" size="icon-sm" @click="closeSubPanel">
            <X class="h-3.5 w-3.5" />
          </Button>
        </div>

        <!-- 3 Official Modes -->
        <div class="grid grid-cols-3 gap-1.5">
          <button
            v-for="m in ['basic', 'advanced', 'fast'] as WalkmanMode[]"
            :key="m"
            type="button"
            class="rounded-xl border p-2 text-left transition-colors cursor-pointer"
            :class="
              config.mode === m
                ? 'border-primary/60 bg-primary/15 text-foreground'
                : 'border-white/10 bg-white/[0.03] text-muted-foreground hover:border-white/20'
            "
            @click="switchMode(m)"
          >
            <div class="text-xs font-semibold">{{ WALKMAN_MODE_META[m].title }}</div>
            <div class="mt-0.5 text-[10px] opacity-80">{{ WALKMAN_MODE_META[m].desc }}</div>
          </button>
        </div>

        <!-- Fixed min-height wrapper prevents vertical bounce when switching between the 3 modes -->
        <div class="min-h-[164px]">
          <Card v-if="config.mode === 'basic'" class="divide-y divide-white/[0.06]">
            <div class="flex items-center justify-between px-3 py-2.5 text-xs">
              <span>单词拼读（官方四语调女声）</span>
              <Switch
                :model-value="config.baseSpell"
                @update:model-value="(v) => emit('updateConfig', { baseSpell: !!v })"
              />
            </div>
            <div class="flex items-center justify-between px-3 py-2.5 text-xs">
              <span>慢速重播单词（0.72×）</span>
              <Switch
                :model-value="config.baseSlowWord"
                @update:model-value="(v) => emit('updateConfig', { baseSlowWord: !!v })"
              />
            </div>
          </Card>

          <Card v-else-if="config.mode === 'advanced'" class="divide-y divide-white/[0.06]">
            <div class="flex items-center justify-between px-3 py-2.5 text-xs">
              <span>单词拼读</span>
              <Switch
                :model-value="config.advSpell"
                @update:model-value="(v) => emit('updateConfig', { advSpell: !!v })"
              />
            </div>
            <div class="flex items-center justify-between px-3 py-2.5 text-xs">
              <span>慢速重播例句（0.75×）</span>
              <Switch
                :model-value="config.advSentenceSlow"
                @update:model-value="(v) => emit('updateConfig', { advSentenceSlow: !!v })"
              />
            </div>
            <div class="flex items-center justify-between px-3 py-2.5 text-xs">
              <span>播放单词释义（官方 TTS）</span>
              <Switch
                :model-value="config.advWordInterpret"
                @update:model-value="(v) => emit('updateConfig', { advWordInterpret: !!v })"
              />
            </div>
            <div class="flex items-center justify-between px-3 py-2.5 text-xs">
              <span>播放例句中文译文（官方 TTS）</span>
              <Switch
                :model-value="config.advExampleZh"
                @update:model-value="(v) => emit('updateConfig', { advExampleZh: !!v })"
              />
            </div>
          </Card>

          <Card v-else class="space-y-3 p-3 text-xs">
            <div class="flex items-center justify-between">
              <span>单词播放次数</span>
              <div class="flex gap-1">
                <Button
                  v-for="[val, lbl] in [
                    [1, '1'],
                    [2, '2'],
                    [3, '3'],
                    [0, '无限']
                  ]"
                  :key="val"
                  :variant="config.fastPlayCount === val ? 'default' : 'outline'"
                  size="xs"
                  @click="emit('updateConfig', { fastPlayCount: val as 0 | 1 | 2 | 3 })"
                >
                  {{ lbl }}
                </Button>
              </div>
            </div>
            <div class="flex items-center justify-between">
              <span>播放倍速</span>
              <div class="flex gap-1">
                <Button
                  v-for="sp in [0.8, 1, 1.2, 1.4] as const"
                  :key="sp"
                  :variant="config.fastPlaySpeed === sp ? 'default' : 'outline'"
                  size="xs"
                  @click="emit('updateConfig', { fastPlaySpeed: sp })"
                >
                  {{ sp }}×
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <Button
          variant="default"
          size="sm"
          class="w-full"
          data-act="walkman-apply-settings"
          @click="applySettingsAndPlay"
        >
          {{ isPlaying ? '完成（设置已即时生效）' : '开始播放' }}
        </Button>
      </div>

      <!-- Sub-panel: Playlist -->
      <div
        v-else-if="activeSubPanel === 'playlist'"
        class="flex max-h-[75%] flex-col rounded-t-2xl border-t border-white/15 bg-[#14161e] shadow-2xl"
      >
        <div class="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
          <span class="text-xs font-semibold">播放列表（{{ playlist.length }} 词）</span>
          <Button variant="ghost" size="icon-sm" @click="closeSubPanel">
            <X class="h-3.5 w-3.5" />
          </Button>
        </div>
        <div class="lexis-scroll flex-1 divide-y divide-white/[0.05] overflow-y-auto px-3 py-1">
          <button
            v-for="(w, i) in playlist"
            :key="w.id"
            type="button"
            class="flex w-full items-center justify-between gap-2 py-2 text-left text-xs hover:text-primary cursor-pointer"
            :class="i === index ? 'text-primary font-semibold' : 'text-foreground/90'"
            @click="jumpTo(i)"
          >
            <div class="flex min-w-0 items-center gap-2">
              <Play v-if="i === index" class="h-3 w-3 fill-primary text-primary shrink-0" />
              <span v-else class="w-4 font-mono text-[10px] text-muted-foreground">{{
                i + 1
              }}</span>
              <span class="truncate">{{ w.w }}</span>
            </div>
            <span class="max-w-[180px] truncate text-[11px] text-muted-foreground">
              {{ w.senses?.[0]?.i || '' }}
            </span>
          </button>
        </div>
      </div>

      <!-- Sub-panel: Sleep Timer -->
      <div
        v-else-if="activeSubPanel === 'timer'"
        class="rounded-t-2xl border-t border-white/15 bg-[#14161e] p-4 shadow-2xl space-y-2.5"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold">定时关闭</span>
          <Button variant="ghost" size="icon-sm" @click="closeSubPanel">
            <X class="h-3.5 w-3.5" />
          </Button>
        </div>
        <div class="grid grid-cols-5 gap-1.5">
          <Button
            v-for="m in [0, 15, 30, 45, 60]"
            :key="m"
            :variant="timerMinutes === m ? 'default' : 'outline'"
            size="xs"
            @click="setSleepTimer(m)"
          >
            {{ m === 0 ? '不开启' : `${m}分` }}
          </Button>
        </div>
      </div>
    </div>
  </div>
</template>
