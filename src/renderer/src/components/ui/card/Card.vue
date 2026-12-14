<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@renderer/lib/utils'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div
    :class="
      cn('rounded-xl border border-white/[0.08] bg-white/[0.04] text-card-foreground', props.class)
    "
  >
    <slot />
  </div>
</template>
