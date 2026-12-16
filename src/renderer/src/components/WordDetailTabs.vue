<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Eye, Film, Sparkles, Square, Volume2 } from '@lucide/vue'
import type {
  AccentType,
  AiConfig,
  DetailTab,
  DictLookupResult,
  StudyMode,
  WordDetail,
  WordItem
} from '@shared/types'
import { Tabs, TabsList, TabsTrigger } from '@renderer/components/ui/tabs'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Card } from '@renderer/components/ui/card'
import { parseRootHighlight, tokenizeSentence } from '@renderer/utils/syllables'
import AiWordLabTab from './AiWordLabTab.vue'
import WordLookupPopover from './WordLookupPopover.vue'

const props = defineProps<{
  word: WordItem
  detail: WordDetail | null
  detailLoading?: boolean
  mode: StudyMode
  tab: DetailTab
  revealed: boolean
  accent: AccentType
  exRate: number
  showExampleImage: boolean
  playingKey: string | null
  aiConfig?: AiConfig
  registerEscHandler?: (fn: () => boolean) => () => void
}>()

const emit = defineEmits<{
  'update:tab': [tab: DetailTab]
  reveal: []
  playUrl: [url: string, key: string, fallbackText?: string]
  speak: [text: string, key: string, lemma?: string, accentOverride?: AccentType]
  openAiSettings: []
}>()

const lookedUp = ref<DictLookupResult | null>(null)
const lookupLoading = ref(false)
const selectedToken = ref<string | null>(null)

function closeLookup(): void {
  lookedUp.value = null
  lookupLoading.value = false
  selectedToken.value = null
}

let unregisterEsc: (() => void) | null = null

onMounted(() => {
  if (props.registerEscHandler) {
    unregisterEsc = props.registerEscHandler(() => {
      if (lookedUp.value) {
        closeLookup()
        return true
      }
      return false
    })
  }
})

onUnmounted(() => {
  unregisterEsc?.()
})

watch(
  () => [props.word.id, props.tab],
  () => {
    closeLookup()
  }
)

async function onClickExampleWord(raw: string): Promise<void> {
  const clean = raw.trim()
  if (!clean) return
  const low = clean.toLowerCase()
  selectedToken.value = low
  lookedUp.value = { query: clean, word: clean, us: '', uk: '', senses: [] }
  lookupLoading.value = true
  emit('speak', clean, `tap:${low}`)
  try {
    const hit = await window.api.lookupWord(clean)
    if (selectedToken.value !== low) return
    if (hit) {
      lookedUp.value = hit
    }
  } finally {
    if (selectedToken.value === low) lookupLoading.value = false
  }
}

const examples = computed(() => props.detail?.ex || [])
const phrases = computed(() => props.detail?.phrase || [])
const confuseWords = computed(() => props.detail?.confuse || [])
const rootHlSegments = computed(() => parseRootHighlight(props.word.root?.hl || ''))

const hasRootData = computed(
  () =>
    !!(
      props.word.root &&
      (props.word.root.hl ||
        props.word.root.pre ||
        props.word.root.root ||
        props.word.root.suf ||
        props.word.root.mem)
    )
)
const hasFamData = computed(() => (props.word.fam?.length || 0) > 0)
const hasSynData = computed(() => (props.word.syn?.length || 0) > 0)

const tabItems = computed<Array<{ value: DetailTab; label: string }>>(() => {
  const list: Array<{ value: DetailTab; label: string }> = [
    { value: 'senses', label: '释义' },
    { value: 'ex', label: '例句' },
    { value: 'phr', label: '词组' }
  ]
  if (hasRootData.value) list.push({ value: 'root', label: '词根' })
  if (hasFamData.value) list.push({ value: 'fam', label: '派生' })
  list.push({ value: 'syn', label: hasSynData.value ? '近义' : '易混' })
  if (props.aiConfig?.enabled) list.push({ value: 'ai', label: 'AI 精讲' })
  return list
})

const tabGridClass = computed(() => {
  const len = tabItems.value.length
  if (len === 4) return 'grid-cols-4'
  if (len === 5) return 'grid-cols-5'
  if (len === 6) return 'grid-cols-6'
  return 'grid-cols-7'
})

watch(tabItems, (items) => {
  if (!items.some((t) => t.value === props.tab)) {
    emit('update:tab', 'senses')
  }
})

const fallbackExample = computed(() => {
  const raw = props.word.root?.ex || ''
  if (!raw) return null
  const [en, ...zh] = raw.split('\n')
  return { en, zh: zh.join(' ') }
})

function hasValidStill(img?: string): boolean {
  return !!img && img !== '*' && img.includes('/')
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="px-4 pt-2">
      <Tabs :model-value="tab" @update:model-value="(val) => emit('update:tab', val as DetailTab)">
        <TabsList class="grid w-full bg-contrast/[0.045] p-0.5" :class="tabGridClass">
          <TabsTrigger
            v-for="item in tabItems"
            :key="item.value"
            :value="item.value"
            :data-tab="item.value"
            class="px-1 py-1 text-[11px] data-[state=active]:bg-primary/18 data-[state=active]:text-primary"
          >
            {{ item.label }}
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>

    <div class="lexis-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <!-- Senses -->
      <div v-if="tab === 'senses'" class="space-y-2.5">
        <div
          v-if="!word.senses?.length"
          class="rounded-xl border border-line-soft bg-contrast/[0.03] px-3 py-6 text-center text-xs text-muted-foreground"
        >
          {{ detail ? '该词条暂无释义（可查看例句或开启 AI 精讲补充）' : '正在加载词条释义…' }}
        </div>
        <div
          v-for="(s, idx) in word.senses || []"
          :key="idx"
          class="lexis-definition flex items-start gap-2.5 rounded-xl border border-line-soft bg-contrast/[0.03] px-3 py-2.5 transition-all"
        >
          <Badge variant="default" class="mt-0.5 min-w-[34px] justify-center font-serif italic">
            {{ s.p || '释义' }}
          </Badge>
          <span
            class="flex-1 text-[13.5px] leading-relaxed text-foreground/92 transition-all duration-200"
            :class="mode === 'recall' && !revealed ? 'blur-[6px] opacity-45 select-none' : ''"
          >
            {{ s.i }}
          </span>
        </div>

        <div
          v-if="mode === 'recall' && !revealed"
          class="flex flex-col items-center gap-2.5 pt-3 text-center"
        >
          <p class="text-[11.5px] text-muted-foreground">先在脑海回忆词义，再揭晓答案</p>
          <Button variant="soft" size="sm" data-act="reveal" class="px-5" @click="emit('reveal')">
            <Eye class="h-3.5 w-3.5" />
            看答案
            <kbd class="ml-1 rounded bg-primary/20 px-1 py-0.5 text-[9.5px] font-mono">Space</kbd>
          </Button>
        </div>

        <div
          v-else-if="word.root?.mem"
          class="mt-3 rounded-xl border border-primary/20 bg-primary/[0.07] px-3 py-2.5"
        >
          <div class="mb-1 flex items-center gap-1.5 text-[10.5px] font-medium text-primary">
            <Sparkles class="h-3 w-3" />
            助记提示
          </div>
          <p class="text-xs leading-relaxed text-foreground/85">{{ word.root.mem }}</p>
        </div>
      </div>

      <!-- Examples -->
      <div v-else-if="tab === 'ex'" class="space-y-2.5">
        <template v-if="examples.length">
          <Card
            v-for="(x, i) in examples"
            :key="i"
            class="relative overflow-hidden p-3 transition-colors hover:border-contrast/15"
          >
            <img
              v-if="showExampleImage && hasValidStill(x.i)"
              :src="`https://hwstatic.beingfine.cn/${x.i}`"
              :alt="x.b || word.w"
              loading="lazy"
              class="mb-2.5 h-24 w-full rounded-lg object-cover opacity-90"
            />
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div
                  v-if="x.b"
                  class="mb-1.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-primary/90"
                >
                  <Film class="h-3 w-3 shrink-0" />
                  <span class="truncate">{{ x.b }}</span>
                </div>
                <p class="text-[13px] leading-relaxed text-foreground/95">
                  <template v-for="(tok, sIdx) in tokenizeSentence(x.e, word.w)" :key="sIdx">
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
                <p v-if="x.c" class="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {{ x.c }}
                </p>
              </div>
              <Button
                v-if="x.u || x.e"
                variant="outline"
                size="icon"
                class="h-7 w-7 shrink-0 rounded-full border-primary/30 text-primary hover:bg-primary/20"
                :class="
                  playingKey === `ex:${word.id}:${i}` ? 'bg-primary/25 ring-1 ring-primary/50' : ''
                "
                :title="x.u ? '播放原声例句' : '朗读例句'"
                @click="
                  x.u
                    ? emit(
                        'playUrl',
                        /^(https?:\/\/|local-audio:\/\/)/i.test(x.u)
                          ? x.u
                          : `https://hwstatic.beingfine.cn${x.u}`,
                        `ex:${word.id}:${i}`,
                        x.e
                      )
                    : emit('speak', x.e, `ex:${word.id}:${i}`)
                "
              >
                <Square v-if="playingKey === `ex:${word.id}:${i}`" class="h-3 w-3 fill-current" />
                <Volume2 v-else class="h-3.5 w-3.5" />
              </Button>
            </div>
          </Card>
          <p class="pt-0.5 text-center text-[10.5px] text-muted-foreground/75">
            点击例句任意单词可查词发音 · 共 {{ examples.length }} 条 · 语速 {{ exRate }}×
          </p>
        </template>

        <template v-else-if="fallbackExample">
          <Card class="border-l-2 border-l-primary/70 p-3">
            <p class="text-[13px] leading-relaxed text-foreground/92">
              <template
                v-for="(tok, sIdx) in tokenizeSentence(fallbackExample.en, word.w)"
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
            <p v-if="fallbackExample.zh" class="mt-1 text-xs text-muted-foreground">
              {{ fallbackExample.zh }}
            </p>
            <Button
              variant="soft"
              size="xs"
              class="mt-2.5"
              @click="emit('speak', fallbackExample.en, `tts:${word.id}`)"
            >
              <Volume2 class="h-3 w-3" />
              朗读例句
            </Button>
          </Card>
        </template>

        <div
          v-else-if="detailLoading"
          class="flex items-center justify-center gap-1.5 py-8 text-xs text-muted-foreground"
        >
          <span
            class="h-3 w-3 animate-spin rounded-full border-2 border-primary/40 border-t-primary"
          />
          <span>正在加载双语例句…</span>
        </div>
        <div v-else class="py-8 text-center text-xs text-muted-foreground">该词暂无例句</div>
      </div>

      <!-- Phrases -->
      <div v-else-if="tab === 'phr'" class="space-y-2">
        <template v-if="phrases.length">
          <Card
            v-for="(p, i) in phrases"
            :key="i"
            class="flex items-center justify-between gap-2.5 px-3 py-2.5 hover:border-contrast/15"
          >
            <div class="min-w-0 flex-1">
              <p class="text-[13px] font-medium text-foreground/95">
                <template v-for="(tok, sIdx) in tokenizeSentence(p.en, word.w)" :key="sIdx">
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
              <p v-if="p.cn" class="mt-0.5 text-xs text-muted-foreground">{{ p.cn }}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <Button
                variant="outline"
                size="icon-sm"
                class="rounded-full border-primary/30 text-primary hover:bg-primary/20"
                :class="
                  playingKey === `phr-tts:${word.id}:${i}`
                    ? 'bg-primary/25 ring-1 ring-primary/50'
                    : ''
                "
                :title="`朗读词组 (${accent})`"
                @click="emit('speak', p.en, `phr-tts:${word.id}:${i}`)"
              >
                <Square
                  v-if="playingKey === `phr-tts:${word.id}:${i}`"
                  class="h-2.5 w-2.5 fill-current"
                />
                <Volume2 v-else class="h-3 w-3" />
              </Button>
              <Button
                v-if="p.fid"
                variant="ghost"
                size="icon-sm"
                class="rounded-full text-muted-foreground hover:bg-contrast/10 hover:text-primary"
                :class="playingKey === `phr-ex:${word.id}:${i}` ? 'bg-primary/20 text-primary' : ''"
                title="播放含该词组的影视原声例句"
                @click="
                  emit(
                    'playUrl',
                    `https://hwstatic.beingfine.cn/sentence/audio/${p.fid}.mp3`,
                    `phr-ex:${word.id}:${i}`,
                    p.en
                  )
                "
              >
                <Square
                  v-if="playingKey === `phr-ex:${word.id}:${i}`"
                  class="h-2.5 w-2.5 fill-current"
                />
                <Film v-else class="h-3 w-3" />
              </Button>
            </div>
          </Card>
          <p class="pt-0.5 text-center text-[10.5px] text-muted-foreground/75">
            点击词组任意单词可查词发音 · 共 {{ phrases.length }} 条
          </p>
        </template>
        <div v-else class="py-8 text-center text-xs text-muted-foreground">该词暂无词组搭配</div>
      </div>

      <!-- Word Root -->
      <div v-else-if="tab === 'root'" class="space-y-2">
        <template
          v-if="
            word.root &&
            (word.root.hl || word.root.pre || word.root.root || word.root.suf || word.root.mem)
          "
        >
          <Card v-if="rootHlSegments.length" class="px-3.5 py-2.5">
            <div class="text-[10.5px] text-muted-foreground">结构拆分</div>
            <div class="mt-1 font-mono text-base tracking-wide text-foreground">
              <template v-for="(seg, i) in rootHlSegments" :key="i">
                <span v-if="seg.highlight" class="font-bold text-primary">{{ seg.text }}</span>
                <span v-else>{{ seg.text }}</span>
              </template>
            </div>
          </Card>

          <Card v-if="word.root.pre" class="flex items-start gap-2.5 px-3 py-2.5">
            <Badge variant="info" class="mt-0.5 shrink-0">前缀</Badge>
            <span class="text-xs leading-relaxed text-foreground/90">{{ word.root.pre }}</span>
          </Card>

          <Card v-if="word.root.root" class="flex items-start gap-2.5 px-3 py-2.5">
            <Badge variant="default" class="mt-0.5 shrink-0">词根</Badge>
            <span class="text-xs leading-relaxed text-foreground/90">{{ word.root.root }}</span>
          </Card>

          <Card v-if="word.root.suf" class="flex items-start gap-2.5 px-3 py-2.5">
            <Badge variant="success" class="mt-0.5 shrink-0">后缀</Badge>
            <span class="text-xs leading-relaxed text-foreground/90">{{ word.root.suf }}</span>
          </Card>

          <Card v-if="word.root.mem" class="border-primary/25 bg-primary/[0.07] px-3 py-2.5">
            <div class="mb-1 text-[10.5px] font-medium text-primary">词源记忆</div>
            <p class="text-xs leading-relaxed text-foreground/90">{{ word.root.mem }}</p>
          </Card>
        </template>
        <div v-else class="py-8 text-center text-xs text-muted-foreground">
          该词暂无词根拆解数据
        </div>
      </div>

      <!-- Word Family -->
      <div v-else-if="tab === 'fam'" class="space-y-2">
        <template v-if="word.fam?.length">
          <Card
            v-for="(f, i) in word.fam"
            :key="i"
            class="flex items-center justify-between gap-2 px-3 py-2.5 hover:border-contrast/15"
          >
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-semibold text-primary">{{ f.w }}</div>
              <div class="mt-0.5 text-xs text-foreground/85">{{ f.i }}</div>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              class="shrink-0"
              title="朗读派生词"
              @click="emit('speak', f.w, `fam:${f.w}`)"
            >
              <Volume2 class="h-3.5 w-3.5" />
            </Button>
          </Card>
        </template>
        <div v-else class="py-8 text-center text-xs text-muted-foreground">暂无派生词记录</div>
      </div>

      <!-- AI Deep Word Lab & Micro Sentence -->
      <AiWordLabTab
        v-else-if="tab === 'ai' && aiConfig?.enabled"
        :word="word"
        :detail="detail"
        :ai-config="aiConfig"
        :accent="accent"
        :playing-key="playingKey"
        :register-esc-handler="registerEscHandler"
        @speak="(text, key, lemma, acc) => emit('speak', text, key, lemma, acc)"
        @open-ai-settings="emit('openAiSettings')"
      />

      <!-- Synonyms & Confusable -->
      <div v-else class="space-y-3">
        <div v-if="word.syn?.length" class="space-y-2">
          <div class="text-[11px] font-medium text-muted-foreground">近义表达</div>
          <Card v-for="(s, i) in word.syn" :key="i" class="flex items-center gap-2.5 px-3 py-2">
            <Badge variant="default" class="font-serif italic">{{ s.pos }}</Badge>
            <span class="text-xs text-foreground/90">{{ s.i }}</span>
          </Card>
        </div>

        <div v-if="confuseWords.length" class="space-y-2">
          <div class="text-[11px] font-medium text-muted-foreground">形近 / 易混词（点击发音）</div>
          <div class="flex flex-wrap gap-1.5">
            <Button
              v-for="cw in confuseWords"
              :key="cw"
              variant="outline"
              size="xs"
              class="rounded-full font-mono text-[11.5px]"
              @click="emit('speak', cw, `confuse:${cw}`)"
            >
              <Volume2 class="h-3 w-3 text-primary/80" />
              {{ cw }}
            </Button>
          </div>
        </div>

        <div
          v-if="!word.syn?.length && !confuseWords.length"
          class="rounded-lg bg-contrast/[0.03] px-3 py-6 text-center text-xs text-muted-foreground"
        >
          该词暂无形近或易混词
        </div>
      </div>

      <!-- Tap-to-lookup mini dictionary popover (shared across Examples & Phrases) -->
      <WordLookupPopover
        v-if="tab === 'ex' || tab === 'phr'"
        class="mt-2.5"
        :looked-up="lookedUp"
        :loading="lookupLoading"
        @close="closeLookup"
        @speak="(text, key, lemma, acc) => emit('speak', text, key, lemma, acc)"
      />
    </div>
  </div>
</template>
