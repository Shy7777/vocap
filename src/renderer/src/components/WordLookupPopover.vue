<script setup lang="ts">
import { Volume2, X } from '@lucide/vue'
import type { AccentType, DictLookupResult, DictLookupSource } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Card } from '@renderer/components/ui/card'

defineProps<{
  lookedUp: DictLookupResult | null
  loading?: boolean
}>()

const emit = defineEmits<{
  close: []
  speak: [text: string, key: string, lemma?: string, accentOverride?: AccentType]
}>()

const SOURCE_LABELS: Record<DictLookupSource, string> = {
  book: '词书',
  'local-books': '本地词库',
  ecdict: 'ECDICT 离线',
  cloud: '云端词典',
  youdao: '有道词典'
}
</script>

<template>
  <Card
    v-if="lookedUp"
    data-panel="word-lookup-popover"
    class="sticky bottom-0 z-10 border-primary/35 bg-[#151720]/96 p-3 shadow-xl backdrop-blur-md"
  >
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-sm font-bold text-foreground">{{ lookedUp.query }}</span>
          <span
            v-if="lookedUp.lemma && lookedUp.lemma !== lookedUp.query.toLowerCase()"
            class="text-[10.5px] text-muted-foreground"
          >
            → {{ lookedUp.word }}
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/12 px-1.5 py-0.5 font-mono text-[10.5px] text-primary hover:bg-primary/20 cursor-pointer"
            @click="emit('speak', lookedUp.query, `tap-uk:${lookedUp.query}`, lookedUp.lemma, 'UK')"
          >
            <span>英</span>
            <span v-if="lookedUp.uk || lookedUp.us">/{{ lookedUp.uk || lookedUp.us }}/</span>
            <Volume2 class="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground hover:text-foreground cursor-pointer"
            @click="emit('speak', lookedUp.query, `tap-us:${lookedUp.query}`, lookedUp.lemma, 'US')"
          >
            <span>美</span>
            <Volume2 class="h-2.5 w-2.5 text-primary" />
          </button>
          <span
            v-if="lookedUp.source"
            data-lookup-source="true"
            class="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] text-muted-foreground/85"
          >
            {{ SOURCE_LABELS[lookedUp.source] }}
          </span>
        </div>
        <div v-if="lookedUp.senses.length" class="mt-1.5 space-y-0.5">
          <div
            v-for="(s, idx) in lookedUp.senses.slice(0, 3)"
            :key="idx"
            class="text-xs leading-snug text-foreground/88"
          >
            <span v-if="s.p" class="mr-1 font-serif italic text-primary">{{ s.p }}</span>
            <span>{{ s.i }}</span>
          </div>
        </div>
        <p v-else-if="loading" class="mt-1 text-[11px] text-muted-foreground">正在查询释义…</p>
        <p v-else-if="lookedUp.error" class="mt-1 text-[11px] text-amber-300/90">
          {{ lookedUp.error }}
        </p>
        <p v-else class="mt-1 text-[11px] text-muted-foreground">
          已尝试播放发音（当前词库未收录该词）
        </p>
      </div>
      <Button variant="ghost" size="icon-sm" class="h-6 w-6 shrink-0" @click="emit('close')">
        <X class="h-3.5 w-3.5" />
      </Button>
    </div>
  </Card>
</template>
