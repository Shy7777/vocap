<script setup lang="ts">
import { Disc3 } from '@lucide/vue'

withDefaults(
  defineProps<{
    playing: boolean
    subtitle?: string
    totalDots?: number
    filledDots?: number
  }>(),
  {
    subtitle: '',
    totalDots: 0,
    filledDots: 0
  }
)
</script>

<template>
  <div class="flex flex-col items-center justify-center py-6 select-none">
    <!-- Spinning vinyl turntable disc -->
    <div class="relative flex h-44 w-44 items-center justify-center">
      <!-- Outer ambient halo -->
      <div
        class="absolute inset-0 rounded-full bg-primary/10 blur-xl transition-opacity duration-500"
        :class="playing ? 'opacity-100' : 'opacity-25'"
      />
      <!-- Vinyl record -->
      <div
        class="relative flex h-40 w-40 items-center justify-center rounded-full border border-white/15 bg-gradient-to-br from-[#232530] via-[#13141b] to-[#1d1f29] shadow-2xl"
        :style="{
          animation: 'lexis-spin 8s linear infinite',
          animationPlayState: playing ? 'running' : 'paused'
        }"
      >
        <div class="absolute inset-3 rounded-full border border-white/[0.06]" />
        <div class="absolute inset-6 rounded-full border border-white/[0.06]" />
        <div class="absolute inset-9 rounded-full border border-white/[0.07]" />
        <!-- Center amber label -->
        <div
          class="flex h-14 w-14 items-center justify-center rounded-full border border-primary/40 bg-gradient-to-br from-primary/35 to-primary/15 shadow-inner"
        >
          <Disc3 class="h-6 w-6 text-primary" />
        </div>
      </div>
    </div>

    <!-- Play count indicator dots (used in Dictation) -->
    <div v-if="totalDots > 0" class="mt-4 flex items-center gap-2">
      <span class="text-[11px] text-muted-foreground">播放次数</span>
      <div class="flex items-center gap-1.5">
        <span
          v-for="n in totalDots"
          :key="n"
          class="h-2 w-2 rounded-full transition-all duration-200"
          :class="
            n <= filledDots
              ? 'bg-primary shadow-[0_0_8px_rgba(255,159,46,0.8)] scale-110'
              : 'bg-white/18'
          "
        />
      </div>
    </div>

    <p v-if="subtitle" class="mt-3 text-xs text-muted-foreground">{{ subtitle }}</p>
  </div>
</template>

<style scoped>
@keyframes lexis-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
