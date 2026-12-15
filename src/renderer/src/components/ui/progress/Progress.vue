<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { ProgressIndicator, ProgressRoot, type ProgressRootProps } from 'reka-ui'
import { cn } from '@renderer/lib/utils'

const props = withDefaults(defineProps<ProgressRootProps & { class?: HTMLAttributes['class'] }>(), {
  modelValue: 0
})

const delegatedProps = computed(() => {
  const { class: _, ...delegated } = props
  return delegated
})

const pct = computed(() => Math.max(0, Math.min(100, props.modelValue ?? 0)))
</script>

<template>
  <ProgressRoot
    v-bind="delegatedProps"
    :class="
      cn('relative h-1.5 w-full overflow-hidden rounded-full bg-contrast/[0.08]', props.class)
    "
  >
    <ProgressIndicator
      class="h-full w-full flex-1 rounded-full bg-gradient-to-r from-primary to-progress-end transition-all duration-300"
      :style="`transform: translateX(-${100 - pct}%);`"
    />
  </ProgressRoot>
</template>
