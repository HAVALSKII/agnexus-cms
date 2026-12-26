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
  Math.max(5, Math.min(20, props.modelValue.split("\n").length + 1)),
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
      Допускается любое корректное JSON-значение, включая null.
    </span>
  </div>
</template>

<style scoped>
.setting-editor {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.setting-editor textarea {
  width: 100%;
  min-height: 120px;
  resize: vertical;
  padding: 12px;
  border: 1px solid #e2e5ec;
  border-radius: 7px;
  outline: none;
  background: #fafbfc;
  color: #34384a;
  font-family: Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.6;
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
