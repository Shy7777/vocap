<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { TabsList, type TabsListProps } from 'reka-ui'
import { cn } from '@renderer/lib/utils'

const props = defineProps<TabsListProps & { class?: HTMLAttributes['class'] }>()

const delegatedProps = computed(() => {
  const { class: _, ...delegated } = props
  return delegated
})
</script>

<template>
  <TabsList
    v-bind="delegatedProps"
    :class="
      cn(
        'inline-flex items-center justify-center rounded-lg bg-contrast/[0.05] p-0.5 text-muted-foreground',
        props.class
      )
    "
  >
    <slot />
  </TabsList>
</template>
