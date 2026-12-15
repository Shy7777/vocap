<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { SelectIcon, SelectTrigger, type SelectTriggerProps, useForwardProps } from 'reka-ui'
import { ChevronDown } from '@lucide/vue'
import { cn } from '@renderer/lib/utils'

const props = defineProps<SelectTriggerProps & { class?: HTMLAttributes['class'] }>()

const delegatedProps = computed(() => {
  const { class: _, ...delegated } = props
  return delegated
})

const forwarded = useForwardProps(delegatedProps)
</script>

<template>
  <SelectTrigger
    v-bind="forwarded"
    :class="
      cn(
        'flex h-7 items-center justify-between gap-1.5 rounded-lg border border-contrast/12 bg-contrast/[0.06] px-2.5 text-xs text-foreground shadow-sm transition-colors hover:bg-contrast/[0.1] focus:outline-none focus:border-primary/60 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer whitespace-nowrap',
        props.class
      )
    "
  >
    <slot />
    <SelectIcon as-child>
      <ChevronDown class="h-3.5 w-3.5 text-muted-foreground shrink-0" />
    </SelectIcon>
  </SelectTrigger>
</template>
