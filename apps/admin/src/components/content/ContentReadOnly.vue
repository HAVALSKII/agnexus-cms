<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from "vue";
import { EditorContent, useEditor } from "@tiptap/vue-3";
import StarterKit from "@tiptap/starter-kit";

type JsonObject = Record<string, unknown>;

const props = defineProps<{
  modelValue: JsonObject;
}>();

function isTiptapDocument(value: unknown): value is JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const document = value as Record<string, unknown>;

  return document.type === "doc" && Array.isArray(document.content);
}

const isValidDocument = computed(() => isTiptapDocument(props.modelValue));

const editor = useEditor({
  content: isValidDocument.value ? props.modelValue : undefined,
  editable: false,
  extensions: [
    StarterKit.configure({
      heading: {
        levels: [2, 3],
      },
    }),
  ],
});

/**
 * Синхронизируем содержимое редактора, если компонент
 * используется повторно для другого материала.
 */
function updateEditorContent(value: unknown): void {
  if (!editor.value || !isTiptapDocument(value)) {
    return;
  }

  editor.value.commands.setContent(value as never, {
    emitUpdate: false,
  });
}

watch(
  () => props.modelValue,
  (value) => {
    updateEditorContent(value);
  },
  { deep: true },
);

/**
 * Если данные изменились до инициализации редактора,
 * применяем актуальное содержимое после его создания.
 */
watch(editor, (instance) => {
  if (instance) {
    updateEditorContent(props.modelValue);
  }
});

onBeforeUnmount(() => {
  editor.value?.destroy();
});
</script>

<template>
  <div class="content-readonly">
    <div
      v-if="!isValidDocument"
      class="content-readonly__warning"
      role="status"
    >
      <strong>Предпросмотр недоступен</strong>
      <span>
        Этот материал сохранён в старом или неподдерживаемом формате
        содержимого. Исходные данные не изменены.
      </span>
    </div>

    <EditorContent v-else :editor="editor" class="content-readonly__content" />
  </div>
</template>

<style scoped>
.content-readonly {
  min-width: 0;
  color: #34384a;
}

.content-readonly__warning {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 16px;
  border: 1px solid #f0dfbd;
  border-radius: 8px;
  background: #fff9ed;
  color: #815d22;
  font-size: 12px;
  line-height: 1.6;
}

.content-readonly__content {
  min-width: 0;
  color: #34384a;
  font-size: 14px;
  line-height: 1.8;
  overflow-wrap: anywhere;
}

.content-readonly__content :deep(.tiptap) {
  min-height: 40px;
  outline: none;
}

.content-readonly__content :deep(.tiptap p) {
  margin: 0 0 14px;
}

.content-readonly__content :deep(.tiptap h2) {
  margin: 30px 0 14px;
  color: #303548;
  font-size: 24px;
  font-weight: 650;
  line-height: 1.35;
}

.content-readonly__content :deep(.tiptap h3) {
  margin: 24px 0 12px;
  color: #303548;
  font-size: 19px;
  font-weight: 650;
  line-height: 1.4;
}

.content-readonly__content :deep(.tiptap ul),
.content-readonly__content :deep(.tiptap ol) {
  margin: 0 0 16px;
  padding-left: 26px;
}

.content-readonly__content :deep(.tiptap li) {
  padding-left: 3px;
}

.content-readonly__content :deep(.tiptap blockquote) {
  margin: 20px 0;
  padding: 12px 17px;
  border-left: 3px solid #8993c4;
  border-radius: 0 6px 6px 0;
  background: #f7f8fc;
  color: #626a7d;
}

.content-readonly__content :deep(.tiptap a) {
  color: #5869ad;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.content-readonly__content :deep(.tiptap hr) {
  margin: 25px 0;
  border: 0;
  border-top: 1px solid #e1e4eb;
}

.content-readonly__content :deep(.tiptap > *:last-child) {
  margin-bottom: 0;
}
</style>
