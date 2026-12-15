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
      cn('lexis-panel rounded-xl border border-line bg-surface text-card-foreground', props.class)
    "
  >
    <slot />
  </div>
</template>
