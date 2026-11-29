<script setup lang="ts">
withDefaults(
  defineProps<{
    modelValue: number;
    label: string;
    valueText: string;
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
  }>(),
  { min: 0, max: 100, step: 1, disabled: false },
);

const emit = defineEmits<{ (event: 'update:modelValue', value: number): void }>();

function onInput(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value);
  if (Number.isFinite(value)) emit('update:modelValue', value);
}
</script>

<template>
  <label class="rh-slider" :class="{ 'rh-slider-disabled': disabled }">
    <span class="rh-slider-label">{{ label }}</span>
    <input
      type="range"
      :min="min"
      :max="max"
      :step="step"
      :value="modelValue"
      :disabled="disabled"
      :aria-label="label"
      @input="onInput"
    />
    <span class="rh-slider-value">{{ valueText }}</span>
  </label>
</template>
