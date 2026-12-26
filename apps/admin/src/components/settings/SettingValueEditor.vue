<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  modelValue: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const lineCount = computed(() =>
  Math.max(4, Math.min(8, props.modelValue.split("\n").length + 1)),
);
</script>

<template>
  <div class="setting-editor">
    <textarea
      :value="modelValue"
      :rows="lineCount"
      :disabled="disabled"
      spellcheck="false"
      aria-label="JSON-значение настройки"
      @input="
        emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)
      "
    />

    <span class="setting-editor__hint">
      Введите корректное JSON-значение.
    </span>
  </div>
</template>

<style scoped>
.setting-editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.setting-editor textarea {
  width: 100%;
  min-height: 88px;
  max-height: 160px;
  resize: vertical;
  padding: 10px 11px;
  border: 1px solid #e2e5ec;
  border-radius: 7px;
  outline: none;
  background: #fafbfc;
  color: #34384a;
  font-family: Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.5;
  tab-size: 2;
}

.setting-editor textarea:focus {
  border-color: #858fca;
  box-shadow: 0 0 0 3px rgb(112 123 169 / 12%);
}

.setting-editor textarea:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.setting-editor__hint {
  color: #9298a6;
  font-size: 10px;
  line-height: 1.5;
}
</style>
