<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Disc3, Film, Headphones, Pause, Play, SkipForward, Star } from '@lucide/vue'
import type { Skin } from '@shared/skins'
import type { AccentType, CapsuleTextMode, DataSourceMode, WordItem } from '@shared/types'
import { WALKMAN_MODE_META, type WalkmanController } from '@renderer/composables/useWalkman'

const props = defineProps<{
  skin: Skin
  word: WordItem | null
  loggedIn: boolean
  dataSource?: DataSourceMode
  accent: AccentType
  learnedCount: number
  totalCount: number
  fav: boolean
  paused: boolean
  wordOnly?: boolean
  showPhonetic?: boolean
  showMeaning?: boolean
  showProgress?: boolean
  walkmanLyricsBar?: boolean
  dueReviewCount?: number
  reviewPulseActive?: boolean
  opacity?: number
  textColor?: CapsuleTextMode
  walkman?: WalkmanController
}>()

const showPhoneticCol = computed(() =>
  typeof props.showPhonetic === 'boolean' ? props.showPhonetic : !props.wordOnly
)
const showMeaningCol = computed(() =>
  typeof props.showMeaning === 'boolean' ? props.showMeaning : !props.wordOnly
)
const showProgressCol = computed(() => props.showProgress !== false)
const isStealthMode = computed(() => !showPhoneticCol.value && !showMeaningCol.value)

const isLowAlpha = computed(() => (props.opacity ?? 0.82) < 0.55)

const resolvedInk = computed<'light' | 'dark' | undefined>(() => {
  if (props.textColor === 'light') return 'light'
  if (props.textColor === 'dark') return 'dark'
  // Auto mode: light skins switch to crisp high-contrast white text at low opacity
  // so the translucent glass capsule stays legible over dark IDEs & rich wallpapers.
  if (props.skin !== 'default' && isLowAlpha.value) return 'light'
  return undefined
})

const emit = defineEmits<{
  hoverChange: [hovered: boolean]
}>()

const sizerRef = ref<HTMLElement | null>(null)

const isWalkman = computed(() => !!props.walkman?.active.value)
const displayWord = computed<WordItem | null>(() =>
  isWalkman.value ? props.walkman?.activeWord.value || null : props.word
)

const phonetic = computed(() => {
  const w = displayWord.value
  if (!w) return ''
  return props.accent === 'UK' ? w.uk || w.us || '' : w.us || w.uk || ''
})

const shortMeaning = computed(() => {
  const s = displayWord.value?.senses?.[0]
  if (!s) return ''
  return `${s.p ? s.p + ' ' : ''}${s.i || ''}`
})

const wmStage = computed(() => props.walkman?.stage.value || 'idle')
const wmPlaying = computed(() => !!props.walkman?.isPlaying.value)
const wmBlind = computed(() => !!props.walkman?.blindMode.value)
const wmExample = computed(() => props.walkman?.mainExample.value || null)
const wmChars = computed(() => props.walkman?.wordChars.value || [])
const wmActiveLetter = computed(() => props.walkman?.activeLetterIdx.value ?? -1)
const wmIndex = computed(() => props.walkman?.index.value ?? 0)
const wmTotal = computed(() => props.walkman?.playlist.value.length ?? 0)
const wmModeShort = computed(() => {
  const m = props.walkman?.config.value.mode || 'basic'
  return WALKMAN_MODE_META[m].short
})

const showReviewPulse = computed(
  () => !isWalkman.value && !!props.reviewPulseActive && (props.dueReviewCount || 0) > 0
)

const wmLyricsEnabled = computed(() => props.walkmanLyricsBar !== false)

const wmSubtitleKind = computed<'blind' | 'spell' | 'example-en' | 'example-zh' | 'word'>(() => {
  if (!isWalkman.value) return 'word'
  if (wmBlind.value) return 'blind'
  if (!wmLyricsEnabled.value) return 'word'
  if (wmStage.value === 'spell') return 'spell'
  if ((wmStage.value === 'example' || wmStage.value === 'example-slow') && wmExample.value?.e) {
    return 'example-en'
  }
  if (wmStage.value === 'example-zh' && (wmExample.value?.c || wmExample.value?.e)) {
    return 'example-zh'
  }
  return 'word'
})

const wmExampleParts = computed<Array<{ text: string; hit: boolean }>>(() => {
  const en = wmExample.value?.e || ''
  const target = displayWord.value?.w?.trim() || ''
  if (!en) return []
  if (!target) return [{ text: en, hit: false }]
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(\\b${escaped}(?:s|es|ed|ing|d)?\\b)`, 'gi')
  const chunks = en.split(re)
  return chunks
    .filter((c) => c.length > 0)
    .map((c) => ({ text: c, hit: new RegExp(`^${escaped}(?:s|es|ed|ing|d)?$`, 'i').test(c) }))
})

let delayedSyncTimer: ReturnType<typeof setTimeout> | null = null

function syncWidth(): void {
  nextTick(() => {
    const el = sizerRef.value
    if (!el) return
    const width = Math.ceil(el.getBoundingClientRect().width) + 14
    if (width > 0) {
      window.api.fitCapsuleWidth(width)
    }
  })
}

watch(
  [
    () => isWalkman.value,
    () => props.skin,
    () => props.loggedIn,
    () => displayWord.value?.id,
    () => shortMeaning.value,
    () => phonetic.value,
    () => props.accent,
    () => props.fav,
    () => showPhoneticCol.value,
    () => showMeaningCol.value,
    () => showProgressCol.value,
    () => props.learnedCount,
    () => props.totalCount,
    () => wmSubtitleKind.value,
    () => wmExample.value?.e,
    () => wmExample.value?.c,
    () => wmLyricsEnabled.value,
    () => showReviewPulse.value,
    () => props.dueReviewCount,
    () => wmIndex.value,
    () => wmTotal.value,
    () => wmModeShort.value
  ],
  () => {
    syncWidth()
  },
  { immediate: true }
)

onMounted(() => {
  syncWidth()
  // Re-measure right after the 120ms collapse animation completes so capsule always lands at exact content width
  delayedSyncTimer = setTimeout(() => {
    delayedSyncTimer = null
    syncWidth()
  }, 180)
})

interface DragSession {
  sx: number
  sy: number
  wx: number | null
  wy: number | null
  lastX: number | null
  lastY: number | null
  moved: boolean
  active: boolean
}

let drag: DragSession | null = null

function cleanupDrag(): void {
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mouseup', onMouseUp)
  window.removeEventListener('blur', onDragAbort)
  window.api.setDragging(false)
}

function onDragAbort(): void {
  if (drag) drag.active = false
  drag = null
  cleanupDrag()
}

function onMouseDown(ev: MouseEvent): void {
  if (ev.button !== 0) return
  const target = ev.target as HTMLElement | null
  if (target?.closest('button, [data-no-drag]')) return
  ev.preventDefault()
  onDragAbort()

  const session: DragSession = {
    sx: ev.screenX,
    sy: ev.screenY,
    wx: null,
    wy: null,
    lastX: null,
    lastY: null,
    moved: false,
    active: true
  }
  drag = session
  window.api.setDragging(true)
  // Attach listeners synchronously BEFORE awaiting IPC so fast clicks / trackpad taps never miss mouseup
  window.addEventListener('mousemove', onMouseMove)
  window.addEventListener('mouseup', onMouseUp)
  window.addEventListener('blur', onDragAbort)

  void window.api.getBounds().then((b) => {
    if (!session.active || drag !== session) return
    if (!b) {
      onDragAbort()
      return
    }
    session.wx = b.x
    session.wy = b.y
  })
}

function onMouseMove(ev: MouseEvent): void {
  if (!drag || !drag.active) return
  if ((ev.buttons & 1) === 0) {
    onDragAbort()
    return
  }
  if (drag.wx === null || drag.wy === null) return
  const dx = Math.round(ev.screenX - drag.sx)
  const dy = Math.round(ev.screenY - drag.sy)
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) {
    drag.moved = true
  }
  if (drag.moved) {
    const nextX = drag.wx + dx
    const nextY = drag.wy + dy
    if (nextX === drag.lastX && nextY === drag.lastY) return
    drag.lastX = nextX
    drag.lastY = nextY
    window.api.moveWindow({ x: nextX, y: nextY })
  }
}

function onMouseUp(): void {
  const session = drag
  drag = null
  if (session) session.active = false
  cleanupDrag()
  if (!session) return
  if (!session.moved) {
    void window.api.wantMouse(true)
    void window.api.setCollapsed(false)
  }
}

function onWalkmanToggle(): void {
  props.walkman?.togglePlay()
}

function onWalkmanNext(): void {
  props.walkman?.step(1)
}

onUnmounted(() => {
  if (delayedSyncTimer) clearTimeout(delayedSyncTimer)
  onDragAbort()
})
</script>

<template>
  <!-- Hidden natural-width mirror used to size the floating capsule snugly to its content -->
  <div
    ref="sizerRef"
    aria-hidden="true"
    class="pointer-events-none invisible fixed top-0 left-0 inline-flex h-[46px] items-center gap-2.5 px-3.5 whitespace-nowrap"
  >
    <template v-if="isWalkman">
      <span class="h-4 w-4 shrink-0" />
      <template v-if="wmSubtitleKind === 'blind'">
        <span class="text-[13px] font-medium">盲听中 · {{ wmModeShort }}</span>
        <span class="text-[11.5px]">只听不看字</span>
      </template>
      <template v-else-if="wmSubtitleKind === 'spell'">
        <span class="rounded px-1.5 py-0.5 text-[10px]">拼读</span>
        <span class="font-mono text-[15px] font-semibold tracking-[0.14em]">
          {{ wmChars.join(' ') }}
        </span>
      </template>
      <template v-else-if="wmSubtitleKind === 'example-en' || wmSubtitleKind === 'example-zh'">
        <span class="h-3.5 w-3.5 shrink-0" />
        <span class="text-[12.5px]">{{ wmExample?.e }}</span>
        <span v-if="wmExample?.c" class="text-[11.5px]">· {{ wmExample?.c }}</span>
      </template>
      <template v-else-if="displayWord">
        <span class="text-[15px] font-semibold tracking-tight">{{ displayWord.w }}</span>
        <span v-if="phonetic" class="font-mono text-[11.5px]">/{{ phonetic }}/</span>
        <span class="text-[12.5px]">{{ shortMeaning }}</span>
      </template>
      <span v-else class="text-xs">随身听就绪</span>
      <div class="flex items-center gap-1 shrink-0">
        <span class="inline-block h-6 w-6 shrink-0" />
        <span class="inline-block h-6 w-6 shrink-0" />
        <span class="rounded-full px-2 py-0.5 font-mono text-[10.5px] tabular-nums">
          {{ wmIndex + 1 }}/{{ wmTotal }}
        </span>
      </div>
    </template>

    <template v-else>
      <span class="h-2 w-2 rounded-full shrink-0" />
      <template v-if="displayWord">
        <span class="text-[15px] font-semibold tracking-tight">{{ displayWord.w }}</span>
        <span v-if="showPhoneticCol && phonetic" class="font-mono text-[11.5px]"
          >/{{ phonetic }}/</span
        >
        <span v-if="showMeaningCol && shortMeaning" class="text-[12.5px]">{{ shortMeaning }}</span>
      </template>
      <span v-else class="text-xs">
        {{
          dataSource === 'local'
            ? 'Vocap 本地模式 · 点击导入词书'
            : loggedIn
              ? '正在同步在学词书…'
              : 'Vocap · 点击登录或导入词库'
        }}
      </span>
      <div
        v-if="(totalCount > 0 && (fav || showProgressCol)) || showReviewPulse"
        class="flex items-center gap-1.5"
      >
        <span
          v-if="showReviewPulse"
          class="rounded-full px-2 py-0.5 text-[10.5px] font-medium tabular-nums"
        >
          待复习 {{ dueReviewCount }}
        </span>
        <Star v-if="fav" class="h-3.5 w-3.5" />
        <span
          v-if="totalCount > 0 && showProgressCol"
          class="rounded-full px-2 py-0.5 font-mono text-[10.5px] tabular-nums"
        >
          {{ learnedCount }}/{{ totalCount }}
        </span>
      </div>
    </template>
  </div>

  <!-- Visible capsule bar (fixed 46px height so it can never stretch vertically during animations or HMR reloads) -->
  <div
    class="lexis-capsule-surface fixed inset-x-0 bottom-0 flex h-[46px] items-center gap-2.5 rounded-[23px] px-3.5 cursor-grab active:cursor-grabbing overflow-hidden transition-colors"
    :class="isWalkman ? 'border-primary/35 hover:border-primary/55' : 'hover:border-contrast/25'"
    style="-webkit-app-region: no-drag"
    :title="
      isWalkman
        ? '点击展开随身听 · 右键菜单 · 按住拖动位置'
        : '点击展开学习卡 · 右键菜单 · 按住拖动位置'
    "
    :data-capsule-mode="isWalkman ? 'walkman' : isStealthMode ? 'stealth' : 'study'"
    :data-capsule-ink="resolvedInk"
    :data-low-alpha="isLowAlpha ? 'true' : undefined"
    @mouseenter="emit('hoverChange', true)"
    @mouseleave="emit('hoverChange', false)"
    @mousedown="onMouseDown"
  >
    <!-- Walkman Floating Capsule Mode -->
    <template v-if="isWalkman">
      <Disc3
        v-if="wmBlind"
        class="h-4 w-4 shrink-0 text-primary"
        :class="wmPlaying ? 'animate-spin' : 'opacity-60'"
        style="animation-duration: 4s"
      />
      <Headphones
        v-else
        class="h-4 w-4 shrink-0 text-primary"
        :class="wmPlaying ? 'animate-pulse' : 'opacity-65'"
      />

      <!-- Blind Mode -->
      <template v-if="wmSubtitleKind === 'blind'">
        <span class="text-[13px] font-medium text-foreground shrink-0">
          盲听中 · {{ wmModeShort }}
        </span>
        <span class="min-w-0 flex-1 truncate text-[11.5px] text-muted-foreground">
          {{ wmPlaying ? '只听不看字' : '已暂停' }}
        </span>
      </template>

      <!-- Live Letter-by-Letter Spell Highlight -->
      <template v-else-if="wmSubtitleKind === 'spell'">
        <span
          class="rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-medium text-primary shrink-0"
        >
          拼读
        </span>
        <div
          class="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden font-mono text-[15px] font-semibold"
        >
          <span
            v-for="(ch, i) in wmChars"
            :key="i"
            class="transition-all duration-100"
            :class="
              wmActiveLetter === i
                ? 'scale-115 text-primary drop-shadow-[0_0_8px_rgba(var(--glow),0.9)]'
                : wmActiveLetter > i
                  ? 'text-primary/80'
                  : 'text-contrast/60'
            "
          >
            {{ ch }}
          </span>
        </div>
      </template>

      <!-- Live Bilingual Desktop Lyrics Bar (English + Chinese) -->
      <template v-else-if="wmSubtitleKind === 'example-en' || wmSubtitleKind === 'example-zh'">
        <Film class="h-3.5 w-3.5 shrink-0 text-primary" />
        <div class="flex min-w-0 flex-1 items-baseline gap-1.5 overflow-hidden">
          <span
            v-if="wmExample?.e"
            class="truncate text-[12.5px] transition-colors"
            :class="
              wmSubtitleKind === 'example-en'
                ? 'font-medium text-foreground'
                : 'text-muted-foreground'
            "
          >
            <template v-for="(part, idx) in wmExampleParts" :key="idx">
              <strong v-if="part.hit" class="font-semibold text-primary">{{ part.text }}</strong>
              <template v-else>{{ part.text }}</template>
            </template>
          </span>
          <span
            v-if="wmExample?.c"
            class="truncate text-[11.5px] transition-colors shrink-0 max-w-[44%]"
            :class="
              wmSubtitleKind === 'example-zh'
                ? 'font-medium text-primary'
                : 'text-muted-foreground/85'
            "
          >
            · {{ wmExample.c }}
          </span>
        </div>
      </template>

      <!-- Default Word + Phonetic + Meaning -->
      <template v-else-if="displayWord">
        <span
          class="text-[15px] font-semibold tracking-tight shrink-0 transition-colors"
          :class="
            wmStage === 'normal' || wmStage === 'slow' || wmStage === 'repeat'
              ? 'text-primary'
              : 'text-foreground'
          "
        >
          {{ displayWord.w }}
        </span>
        <span v-if="phonetic" class="font-mono text-[11.5px] text-muted-foreground shrink-0">
          /{{ phonetic }}/
        </span>
        <span
          class="min-w-0 flex-1 truncate text-[12.5px] transition-colors"
          :class="wmStage === 'meaning' ? 'text-primary font-medium' : 'text-contrast/78'"
        >
          {{ shortMeaning }}
        </span>
      </template>
      <span v-else class="flex-1 text-xs text-muted-foreground">随身听就绪</span>

      <!-- Direct Walkman Mini Controls -->
      <div class="flex items-center gap-1 shrink-0" data-no-drag>
        <button
          type="button"
          class="flex h-6 w-6 items-center justify-center rounded-full transition-colors cursor-pointer"
          :class="
            wmPlaying
              ? 'bg-primary text-primary-foreground hover:bg-primary/90'
              : 'bg-contrast/12 text-foreground hover:bg-contrast/20'
          "
          :title="wmPlaying ? '暂停随身听 (Space)' : '继续播放 (Space)'"
          data-act="capsule-wm-toggle"
          @click.stop="onWalkmanToggle"
        >
          <Pause v-if="wmPlaying" class="h-3 w-3 fill-current" />
          <Play v-else class="h-3 w-3 translate-x-[0.5px] fill-current" />
        </button>
        <button
          type="button"
          class="flex h-6 w-6 items-center justify-center rounded-full bg-contrast/[0.08] text-contrast/80 hover:bg-contrast/18 hover:text-foreground transition-colors cursor-pointer"
          title="下一词 (→)"
          data-act="capsule-wm-next"
          @click.stop="onWalkmanNext"
        >
          <SkipForward class="h-3 w-3" />
        </button>
        <span
          data-capsule-pill
          class="rounded-full bg-contrast/[0.08] px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-contrast/65"
        >
          {{ wmIndex + 1 }}/{{ wmTotal }}
        </span>
      </div>
    </template>

    <!-- Normal Study Capsule Mode -->
    <template v-else>
      <span class="relative flex h-2 w-2 shrink-0 items-center justify-center">
        <span
          v-if="showReviewPulse"
          class="absolute inline-flex h-3.5 w-3.5 animate-ping rounded-full bg-primary/70"
          style="animation-duration: 2.2s"
        />
        <span
          class="relative h-2 w-2 rounded-full transition-all"
          :class="
            paused
              ? 'bg-contrast/30'
              : showReviewPulse
                ? 'bg-primary shadow-[0_0_12px_rgba(var(--glow),0.95)]'
                : 'bg-primary shadow-[0_0_10px_rgba(var(--glow),0.85)]'
          "
        />
      </span>

      <template v-if="displayWord">
        <span class="text-[15px] font-semibold tracking-tight text-foreground shrink-0">
          {{ displayWord.w }}
        </span>
        <span
          v-if="showPhoneticCol && phonetic"
          class="font-mono text-[11.5px] text-muted-foreground shrink-0"
        >
          /{{ phonetic }}/
        </span>
        <span
          v-if="showMeaningCol && shortMeaning"
          class="min-w-0 flex-1 truncate text-[12.5px] text-contrast/82"
        >
          {{ shortMeaning }}
        </span>
      </template>
      <span v-else class="flex-1 text-xs text-muted-foreground">
        {{
          dataSource === 'local'
            ? 'Vocap 本地模式 · 点击导入词书'
            : loggedIn
              ? '正在同步在学词书…'
              : 'Vocap · 点击登录或导入词库'
        }}
      </span>

      <div
        v-if="(totalCount > 0 && (fav || showProgressCol)) || showReviewPulse"
        class="ml-auto flex items-center gap-1.5 shrink-0"
      >
        <span
          v-if="showReviewPulse"
          data-capsule-pill
          class="rounded-full border border-primary/40 bg-primary/15 px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-primary"
        >
          待复习 {{ dueReviewCount }}
        </span>
        <Star v-if="fav" class="h-3.5 w-3.5 fill-primary text-primary shrink-0" />
        <span
          v-if="totalCount > 0 && showProgressCol"
          data-capsule-pill
          class="rounded-full bg-contrast/[0.08] px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-contrast/65"
        >
          {{ learnedCount }}/{{ totalCount }}
        </span>
      </div>
    </template>
  </div>
</template>
