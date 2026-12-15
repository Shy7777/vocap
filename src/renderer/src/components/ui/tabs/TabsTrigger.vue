<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { injectTabsRootContext, TabsTrigger, type TabsTriggerProps, useForwardProps } from 'reka-ui'
import { cn } from '@renderer/lib/utils'

const props = defineProps<TabsTriggerProps & { class?: HTMLAttributes['class'] }>()
const rootContext = injectTabsRootContext()

const delegatedProps = computed(() => {
  const { class: _, ...delegated } = props
  return delegated
})

const forwarded = useForwardProps(delegatedProps)

function onClick(): void {
  if (!props.disabled) {
    rootContext.changeModelValue(props.value)
  }
}
</script>

<template>
  <TabsTrigger
    v-bind="forwarded"
    :class="
      cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-contrast/[0.13] data-[state=active]:text-foreground data-[state=active]:shadow-sm hover:text-foreground/85',
        props.class
      )
    "
    @click="onClick"
  >
    <slot />
  </TabsTrigger>
</template>
