<script setup lang="ts">
import { computed } from 'vue'
import { Square, Volume2 } from '@lucide/vue'
import {
  extractEnglishSentences,
  parseSectionsToBlocks,
  tokenizeClickableWords
} from '@renderer/utils/aiMarkdown'
import { Button } from '@renderer/components/ui/button'

const props = withDefaults(
  defineProps<{
    text: string
    streaming?: boolean
    compact?: boolean
    interactiveWords?: boolean
    selectedWord?: string | null
    playingKey?: string | null
    sentenceAudioPattern?: RegExp
    excludeTitlePattern?: RegExp
  }>(),
  {
    streaming: false,
    compact: false,
    interactiveWords: true,
    selectedWord: null,
    playingKey: null,
    sentenceAudioPattern: undefined,
    excludeTitlePattern: undefined
  }
)

const emit = defineEmits<{
  clickWord: [word: string]
  speakSentence: [text: string, key: string]
}>()

const sections = computed(() => {
  const all = parseSectionsToBlocks(props.text)
  const filtered = props.excludeTitlePattern
    ? all.filter((s) => !props.excludeTitlePattern!.test(s.title))
    : all
  return filtered.map((sec, idx) => {
    const canSpeak =
      !props.streaming && !!props.sentenceAudioPattern && props.sentenceAudioPattern.test(sec.title)
    const english = canSpeak ? extractEnglishSentences(sec.rawBody) : ''
    return {
      ...sec,
      audioKey: `ai-sec:${idx}:${sec.title}`,
      audioText: english
    }
  })
})

function onWordTap(word: string): void {
  if (!props.interactiveWords || props.streaming) return
  emit('clickWord', word)
}
</script>

<template>
  <div class="space-y-2">
    <div
      v-for="(sec, sIdx) in sections"
      :key="`${sIdx}-${sec.title}`"
      class="rounded-xl border border-line-soft bg-contrast/[0.03]"
      :class="compact ? 'px-2.5 py-2' : 'px-3 py-2.5'"
    >
      <div v-if="sec.title" class="mb-1 flex items-center justify-between gap-2">
        <div
          class="flex items-center gap-1.5 text-[11px] font-semibold tracking-tight text-primary"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-primary/80 shrink-0" />
          <span>{{ sec.title }}</span>
        </div>
        <Button
          v-if="sec.audioText"
          variant="ghost"
          size="icon-sm"
          class="h-6 w-6 rounded-full text-primary hover:bg-primary/15"
          :class="playingKey === sec.audioKey ? 'bg-primary/20 ring-1 ring-primary/45' : ''"
          title="朗读本节英文例句"
          data-act="ai-sec-speak"
          @click.stop="emit('speakSentence', sec.audioText, sec.audioKey)"
        >
          <Square v-if="playingKey === sec.audioKey" class="h-2.5 w-2.5 fill-current" />
          <Volume2 v-else class="h-3 w-3" />
        </Button>
      </div>

      <div class="space-y-1 text-xs leading-relaxed text-foreground/88">
        <template v-for="(blk, bIdx) in sec.blocks" :key="bIdx">
          <div v-if="blk.kind === 'bullet'" class="flex items-start gap-1.5">
            <span class="mt-[6px] h-1 w-1 rounded-full bg-primary/70 shrink-0" />
            <p class="min-w-0 flex-1 break-words select-text">
              <template v-for="(run, rIdx) in blk.runs" :key="rIdx">
                <strong v-if="run.bold" class="font-semibold text-foreground">
                  <template v-if="interactiveWords && !streaming">
                    <template v-for="(tok, tIdx) in tokenizeClickableWords(run.text)" :key="tIdx">
                      <span
                        v-if="tok.isWord"
                        class="rounded px-0.5 -mx-0.5 transition-colors cursor-pointer hover:bg-primary/20 hover:text-primary"
                        :class="
                          selectedWord === tok.text.toLowerCase()
                            ? 'bg-primary/25 text-primary underline decoration-primary/70 underline-offset-2'
                            : ''
                        "
                        title="点击查词并播放官方发音"
                        @click.stop="onWordTap(tok.text)"
                        >{{ tok.text }}</span
                      >
                      <span v-else>{{ tok.text }}</span>
                    </template>
                  </template>
                  <template v-else>{{ run.text }}</template>
                </strong>
                <code
                  v-else-if="run.code"
                  class="rounded bg-contrast/10 px-1 py-0.5 font-mono text-[11px] text-primary/95"
                >
                  <template v-if="interactiveWords && !streaming">
                    <template v-for="(tok, tIdx) in tokenizeClickableWords(run.text)" :key="tIdx">
                      <span
                        v-if="tok.isWord"
                        class="rounded px-0.5 -mx-0.5 transition-colors cursor-pointer hover:bg-primary/25"
                        :class="
                          selectedWord === tok.text.toLowerCase()
                            ? 'bg-primary/30 underline decoration-primary underline-offset-2'
                            : ''
                        "
                        title="点击查词并播放官方发音"
                        @click.stop="onWordTap(tok.text)"
                        >{{ tok.text }}</span
                      >
                      <span v-else>{{ tok.text }}</span>
                    </template>
                  </template>
                  <template v-else>{{ run.text }}</template>
                </code>
                <template v-else>
                  <template v-if="interactiveWords && !streaming">
                    <template v-for="(tok, tIdx) in tokenizeClickableWords(run.text)" :key="tIdx">
                      <span
                        v-if="tok.isWord"
                        class="rounded px-0.5 -mx-0.5 transition-colors cursor-pointer hover:bg-primary/20 hover:text-primary"
                        :class="
                          selectedWord === tok.text.toLowerCase()
                            ? 'bg-primary/25 text-primary underline decoration-primary/70 underline-offset-2'
                            : ''
                        "
                        title="点击查词并播放官方发音"
                        @click.stop="onWordTap(tok.text)"
                        >{{ tok.text }}</span
                      >
                      <span v-else>{{ tok.text }}</span>
                    </template>
                  </template>
                  <template v-else>{{ run.text }}</template>
                </template>
              </template>
            </p>
          </div>

          <p v-else class="break-words select-text">
            <template v-for="(run, rIdx) in blk.runs" :key="rIdx">
              <strong v-if="run.bold" class="font-semibold text-foreground">
                <template v-if="interactiveWords && !streaming">
                  <template v-for="(tok, tIdx) in tokenizeClickableWords(run.text)" :key="tIdx">
                    <span
                      v-if="tok.isWord"
                      class="rounded px-0.5 -mx-0.5 transition-colors cursor-pointer hover:bg-primary/20 hover:text-primary"
                      :class="
                        selectedWord === tok.text.toLowerCase()
                          ? 'bg-primary/25 text-primary underline decoration-primary/70 underline-offset-2'
                          : ''
                      "
                      title="点击查词并播放官方发音"
                      @click.stop="onWordTap(tok.text)"
                      >{{ tok.text }}</span
                    >
                    <span v-else>{{ tok.text }}</span>
                  </template>
                </template>
                <template v-else>{{ run.text }}</template>
              </strong>
              <code
                v-else-if="run.code"
                class="rounded bg-contrast/10 px-1 py-0.5 font-mono text-[11px] text-primary/95"
              >
                <template v-if="interactiveWords && !streaming">
                  <template v-for="(tok, tIdx) in tokenizeClickableWords(run.text)" :key="tIdx">
                    <span
                      v-if="tok.isWord"
                      class="rounded px-0.5 -mx-0.5 transition-colors cursor-pointer hover:bg-primary/25"
                      :class="
                        selectedWord === tok.text.toLowerCase()
                          ? 'bg-primary/30 underline decoration-primary underline-offset-2'
                          : ''
                      "
                      title="点击查词并播放官方发音"
                      @click.stop="onWordTap(tok.text)"
                      >{{ tok.text }}</span
                    >
                    <span v-else>{{ tok.text }}</span>
                  </template>
                </template>
                <template v-else>{{ run.text }}</template>
              </code>
              <template v-else>
                <template v-if="interactiveWords && !streaming">
                  <template v-for="(tok, tIdx) in tokenizeClickableWords(run.text)" :key="tIdx">
                    <span
                      v-if="tok.isWord"
                      class="rounded px-0.5 -mx-0.5 transition-colors cursor-pointer hover:bg-primary/20 hover:text-primary"
                      :class="
                        selectedWord === tok.text.toLowerCase()
                          ? 'bg-primary/25 text-primary underline decoration-primary/70 underline-offset-2'
                          : ''
                      "
                      title="点击查词并播放官方发音"
                      @click.stop="onWordTap(tok.text)"
                      >{{ tok.text }}</span
                    >
                    <span v-else>{{ tok.text }}</span>
                  </template>
                </template>
                <template v-else>{{ run.text }}</template>
              </template>
            </template>
          </p>
        </template>
      </div>
    </div>

    <div v-if="streaming" class="flex items-center gap-1.5 px-1 text-[11px] text-primary/80">
      <span class="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
      <span>AI 正在生成…</span>
    </div>
  </div>
</template>
