<script setup lang="ts">
import type { ToastTone } from '@renderer/composables/useLexisApp'

defineProps<{
  visible: boolean
  message: string
  tone: ToastTone
}>()
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="opacity-0 translate-y-1.5"
    enter-to-class="opacity-100 translate-y-0"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="opacity-100 translate-y-0"
    leave-to-class="opacity-0 translate-y-1"
  >
    <div
      v-if="visible"
      class="lexis-popover pointer-events-none fixed bottom-16 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-xl border px-3.5 py-1.5 text-xs font-medium shadow-xl backdrop-blur-md"
      :class="
        tone === 'success'
          ? 'border-emerald-500/40 bg-[#10231b]/95 text-emerald-200'
          : tone === 'warning'
            ? 'border-amber-500/40 bg-[#261c0f]/95 text-amber-200'
            : tone === 'error'
              ? 'border-rose-500/40 bg-[#271115]/95 text-rose-200'
              : 'border-contrast/15 bg-[#151720]/95 text-foreground'
      "
    >
      {{ message }}
    </div>
  </Transition>
</template>
