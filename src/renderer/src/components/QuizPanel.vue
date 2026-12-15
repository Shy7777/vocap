<script setup lang="ts">
import { CheckCircle2, Sparkles, XCircle } from '@lucide/vue'
import type { QuizState } from '@renderer/composables/useLexisApp'
import { Badge } from '@renderer/components/ui/badge'

defineProps<{
  quiz: QuizState | null
}>()

const emit = defineEmits<{
  pick: [index: number]
}>()

const LETTERS = ['A', 'B', 'C', 'D']
</script>

<template>
  <div class="lexis-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3">
    <div v-if="quiz" class="space-y-2.5">
      <div class="flex items-center justify-between px-0.5">
        <span class="text-[11.5px] text-muted-foreground">选出正确释义 · 按 1-4 快选</span>
        <Badge v-if="quiz.hasConfuse" variant="default" class="gap-1">
          <Sparkles class="h-2.5 w-2.5" />
          易混词强化
        </Badge>
      </div>

      <button
        v-for="(opt, i) in quiz.opts"
        :key="opt.wordId"
        type="button"
        :data-opt="i"
        :disabled="quiz.picked !== null"
        class="group flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer disabled:cursor-default"
        :class="
          quiz.picked === null
            ? 'border-line bg-contrast/[0.045] hover:border-primary/40 hover:bg-contrast/[0.09]'
            : i === quiz.answer
              ? 'border-emerald-500/60 bg-emerald-500/18'
              : i === quiz.picked
                ? 'border-rose-500/60 bg-rose-500/16'
                : 'border-contrast/[0.05] bg-contrast/[0.02] opacity-50'
        "
        @click="emit('pick', i)"
      >
        <span
          class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[10.5px] font-semibold"
          :class="
            quiz.picked !== null && i === quiz.answer
              ? 'bg-emerald-500/30 text-emerald-200'
              : quiz.picked === i
                ? 'bg-rose-500/30 text-rose-200'
                : 'bg-contrast/[0.08] text-muted-foreground group-hover:text-foreground'
          "
        >
          {{ LETTERS[i] }}
        </span>

        <div class="min-w-0 flex-1">
          <div class="flex items-baseline gap-1.5">
            <span v-if="opt.p" class="font-serif text-[11px] italic text-primary shrink-0">
              {{ opt.p }}
            </span>
            <span class="text-[13px] leading-snug text-foreground/95">{{ opt.i }}</span>
          </div>
          <div
            v-if="quiz.picked !== null && !opt.right"
            class="mt-1 flex items-center gap-1.5 text-[10.5px] text-muted-foreground"
          >
            <span class="font-mono text-contrast/65">{{ opt.word }}</span>
            <span v-if="opt.isConfuse" class="text-primary/80">· 形近易混</span>
          </div>
        </div>

        <CheckCircle2
          v-if="quiz.picked !== null && i === quiz.answer"
          class="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
        />
        <XCircle
          v-else-if="quiz.picked !== null && i === quiz.picked"
          class="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
        />
      </button>
    </div>
  </div>
</template>
