<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { TabsContent, type TabsContentProps } from 'reka-ui'
import { cn } from '@renderer/lib/utils'

const props = defineProps<TabsContentProps & { class?: HTMLAttributes['class'] }>()

const delegatedProps = computed(() => {
  const { class: _, ...delegated } = props
  return delegated
})
</script>

<template>
  <TabsContent v-bind="delegatedProps" :class="cn('focus-visible:outline-none', props.class)">
    <slot />
  </TabsContent>
</template>
