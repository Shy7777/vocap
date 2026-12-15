<script setup lang="ts">
import { Check } from '@lucide/vue'
import { SKINS, type Skin } from '@shared/skins'

defineProps<{ modelValue: Skin }>()
const emit = defineEmits<{ 'update:modelValue': [skin: Skin] }>()
</script>

<template>
  <fieldset>
    <legend class="mb-2 text-xs font-medium">界面皮肤</legend>
    <div class="grid grid-cols-3 gap-2">
      <label
        v-for="{ id, label } in SKINS"
        :key="id"
        class="skin-choice relative cursor-pointer rounded-lg border p-1.5"
      >
        <input
          class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          type="radio"
          name="skin"
          :value="id"
          :checked="modelValue === id"
          @change="emit('update:modelValue', id)"
        />
        <span :data-preview="id" aria-hidden="true" class="skin-sample">
          <strong>focus</strong>
          <span>专注</span>
        </span>
        <span class="mt-1.5 flex items-center justify-between px-1 text-xs">
          {{ label }}
          <Check v-if="modelValue === id" class="size-3.5 text-primary" :stroke-width="2.5" />
        </span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.skin-choice:hover {
  border-color: var(--ring);
}

.skin-choice:has(:checked) {
  background: var(--accent);
  border-color: var(--primary);
  color: var(--accent-foreground);
  font-weight: 600;
}

.skin-choice:has(:focus-visible) {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

/* All samples keep their own palette when the surrounding skin changes. */
.skin-sample {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 32px;
  border-radius: 16px;
  background: #101116;
  color: #f4f4f6;
  font-size: 11px;
  font-weight: 400;
}

.skin-sample::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #ff9f2e;
  flex-shrink: 0;
}

.skin-sample span {
  opacity: 0.72;
}

[data-preview='light'] {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  color: #141720;
  border-radius: 16px;
}

[data-preview='light']::before {
  background: #d97706;
}

[data-preview='dingtalk'] {
  background: #ffffff;
  border: 1px solid #e8e9eb;
  color: #171a1d;
  border-radius: 8px;
}

[data-preview='dingtalk']::before {
  background: #0089ff;
}
</style>
