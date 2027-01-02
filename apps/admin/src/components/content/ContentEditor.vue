<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from "vue";
import { EditorContent, useEditor } from "@tiptap/vue-3";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Image from "@tiptap/extension-image";

type JsonObject = Record<string, unknown>;

const props = withDefaults(
  defineProps<{
    modelValue: JsonObject;
    disabled?: boolean;
  }>(),
  {
    disabled: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: JsonObject];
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
  content: isValidDocument.value
    ? props.modelValue
    : {
        type: "doc",
        content: [{ type: "paragraph" }],
      },
  editable: !props.disabled && isValidDocument.value,
  extensions: [
    StarterKit.configure({
      heading: {
        levels: [2, 3],
      },
    }),
    Placeholder.configure({
      placeholder: "Начните писать материал...",
    }),
    Image.configure({
      inline: false,
      allowBase64: false,
      HTMLAttributes: {
        class: "content-editor__image",
      },
    }),
  ],
  onUpdate: ({ editor: currentEditor }) => {
    emit("update:modelValue", currentEditor.getJSON() as JsonObject);
  },
});

watch(
  () => props.modelValue,
  (value) => {
    if (!editor.value || !isTiptapDocument(value)) {
      return;
    }

    const currentValue = JSON.stringify(editor.value.getJSON());
    const nextValue = JSON.stringify(value);

    if (currentValue !== nextValue) {
      editor.value.commands.setContent(value, {
        emitUpdate: false,
      });
    }
  },
  { deep: true },
);

watch(
  () => props.disabled,
  (disabled) => {
    editor.value?.setEditable(!disabled && isValidDocument.value);
  },
);

watch(isValidDocument, (valid) => {
  editor.value?.setEditable(valid && !props.disabled);
});

function toggleLink(): void {
  if (!editor.value) return;

  if (editor.value.isActive("link")) {
    editor.value.chain().focus().unsetLink().run();
    return;
  }

  const url = window.prompt("Введите URL ссылки:");

  if (!url) return;

  const normalizedUrl = url.trim();

  if (!/^(https?:\/\/|mailto:)/i.test(normalizedUrl)) {
    window.alert("Укажите ссылку с http://, https:// или mailto:");
    return;
  }

  editor.value
    .chain()
    .focus()
    .extendMarkRange("link")
    .setLink({ href: normalizedUrl })
    .run();
}

function insertImageByUrl(): void {
  if (!editor.value || props.disabled) return;

  const url = window.prompt("Введите URL изображения:");

  if (!url) return;

  const normalizedUrl = url.trim();

  if (!/^https?:\/\//i.test(normalizedUrl)) {
    window.alert("Укажите полный URL изображения с http:// или https://");
    return;
  }

  editor.value
    .chain()
    .focus()
    .setImage({
      src: normalizedUrl,
      alt: "",
    })
    .run();
}

function setParagraph(): void {
  editor.value?.chain().focus().setParagraph().run();
}

function setHeading(level: 2 | 3): void {
  editor.value?.chain().focus().toggleHeading({ level }).run();
}

function isActive(name: string, attributes?: Record<string, unknown>) {
  return editor.value?.isActive(name, attributes) ?? false;
}

onBeforeUnmount(() => {
  editor.value?.destroy();
});
</script>

<template>
  <div class="content-editor">
    <div v-if="!isValidDocument" class="content-editor__warning" role="alert">
      <strong>Неподдерживаемый формат содержимого.</strong>
      <span>
        Редактор принимает документы Tiptap JSON. Исходные данные не изменены.
      </span>
    </div>

    <template v-else>
      <div
        class="content-editor__toolbar"
        role="toolbar"
        aria-label="Форматирование текста"
      >
        <button
          type="button"
          title="Обычный текст"
          aria-label="Обычный текст"
          :class="{ 'is-active': isActive('paragraph') }"
          :disabled="disabled"
          @click="setParagraph"
        >
          ¶
        </button>

        <button
          type="button"
          title="Заголовок H2"
          aria-label="Заголовок H2"
          :class="{ 'is-active': isActive('heading', { level: 2 }) }"
          :disabled="disabled"
          @click="setHeading(2)"
        >
          H2
        </button>

        <button
          type="button"
          title="Заголовок H3"
          aria-label="Заголовок H3"
          :class="{ 'is-active': isActive('heading', { level: 3 }) }"
          :disabled="disabled"
          @click="setHeading(3)"
        >
          H3
        </button>

        <span class="content-editor__separator" />

        <button
          type="button"
          title="Жирный"
          aria-label="Жирный"
          :class="{ 'is-active': isActive('bold') }"
          :disabled="disabled"
          @click="editor?.chain().focus().toggleBold().run()"
        >
          <strong>B</strong>
        </button>

        <button
          type="button"
          title="Курсив"
          aria-label="Курсив"
          :class="{ 'is-active': isActive('italic') }"
          :disabled="disabled"
          @click="editor?.chain().focus().toggleItalic().run()"
        >
          <em>I</em>
        </button>

        <span class="content-editor__separator" />

        <button
          type="button"
          title="Маркированный список"
          aria-label="Маркированный список"
          :class="{ 'is-active': isActive('bulletList') }"
          :disabled="disabled"
          @click="editor?.chain().focus().toggleBulletList().run()"
        >
          • List
        </button>

        <button
          type="button"
          title="Нумерованный список"
          aria-label="Нумерованный список"
          :class="{ 'is-active': isActive('orderedList') }"
          :disabled="disabled"
          @click="editor?.chain().focus().toggleOrderedList().run()"
        >
          1. List
        </button>

        <span class="content-editor__separator" />

        <button
          type="button"
          title="Ссылка"
          aria-label="Ссылка"
          :class="{ 'is-active': isActive('link') }"
          :disabled="disabled"
          @click="toggleLink"
        >
          <span aria-hidden="true">↗</span>
        </button>

        <button
          type="button"
          title="Изображение по URL"
          aria-label="Изображение по URL"
          :disabled="disabled"
          @click="insertImageByUrl"
        >
          <span aria-hidden="true">▧</span>
        </button>

        <button
          type="button"
          title="Цитата"
          aria-label="Цитата"
          :class="{ 'is-active': isActive('blockquote') }"
          :disabled="disabled"
          @click="editor?.chain().focus().toggleBlockquote().run()"
        >
          “ ”
        </button>

        <button
          type="button"
          title="Горизонтальный разделитель"
          aria-label="Горизонтальный разделитель"
          :disabled="disabled"
          @click="editor?.chain().focus().setHorizontalRule().run()"
        >
          ―
        </button>
      </div>

      <EditorContent :editor="editor" class="content-editor__content" />
    </template>
  </div>
</template>

<style scoped>
.content-editor {
  overflow: hidden;
  border: 1px solid #e1e4eb;
  border-radius: 8px;
  background: #fff;
}

.content-editor__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  padding: 9px;
  border-bottom: 1px solid #e9ebf0;
  background: #f8f9fc;
}

.content-editor__toolbar button {
  display: inline-flex;
  min-width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: #555c6d;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
}

.content-editor__toolbar button:hover:not(:disabled) {
  border-color: #e1e4eb;
  background: #fff;
}

.content-editor__toolbar button.is-active {
  border-color: #cdd2e8;
  background: #e9ebf7;
  color: #424d83;
}

.content-editor__toolbar button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.content-editor__separator {
  width: 1px;
  height: 21px;
  margin: 0 3px;
  background: #dfe2e9;
}

.content-editor__warning {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
  background: #fff8eb;
  color: #815d22;
  font-size: 12px;
  line-height: 1.5;
}

.content-editor__content {
  min-height: 280px;
  padding: 16px;
  color: #303548;
  font-size: 14px;
  line-height: 1.7;
}

.content-editor__content :deep(.tiptap) {
  min-height: 245px;
  outline: none;
}

.content-editor__content :deep(.tiptap p) {
  margin: 0 0 12px;
}

.content-editor__content :deep(.tiptap h2) {
  margin: 24px 0 12px;
  color: #303548;
  font-size: 23px;
  line-height: 1.3;
}

.content-editor__content :deep(.tiptap h3) {
  margin: 20px 0 10px;
  color: #303548;
  font-size: 18px;
  line-height: 1.4;
}

.content-editor__content :deep(.tiptap ul),
.content-editor__content :deep(.tiptap ol) {
  margin: 0 0 14px;
  padding-left: 25px;
}

.content-editor__content :deep(.tiptap blockquote) {
  margin: 16px 0;
  padding: 10px 15px;
  border-left: 3px solid #8993c4;
  background: #f7f8fc;
  color: #626a7d;
}

.content-editor__content :deep(.tiptap a) {
  color: #5869ad;
  text-decoration: underline;
}

.content-editor__content :deep(.tiptap img.content-editor__image) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 18px auto;
  border-radius: 6px;
}

.content-editor__content :deep(.tiptap hr) {
  margin: 22px 0;
  border: 0;
  border-top: 1px solid #e1e4eb;
}

.content-editor__content :deep(.tiptap p.is-editor-empty:first-child::before) {
  float: left;
  height: 0;
  color: #aeb3c0;
  content: attr(data-placeholder);
  pointer-events: none;
}

.content-editor__content :deep(.tiptap > *:last-child) {
  margin-bottom: 0;
}
</style>
