<script setup lang="ts">
import { computed, ref, watch } from "vue";

import SettingValueEditor from "./SettingValueEditor.vue";

import type { SystemSetting, UpdateSettingPayload } from "../../types/settings";

type SettingKind = "text" | "number" | "json";

interface SettingMetadata {
  title: string;
  description: string;
  kind: SettingKind;
  unit?: string;
}

const metadata: Record<string, SettingMetadata> = {
  "site.name": {
    title: "Название сайта",
    description: "Название проекта, используемое в интерфейсе сайта.",
    kind: "text",
  },
  "site.default_locale": {
    title: "Язык по умолчанию",
    description:
      "Основной язык сайта. Например, ru — русский, en — английский.",
    kind: "text",
  },
  "content.default_reading_speed": {
    title: "Скорость чтения",
    description:
      "Количество слов в минуту для расчёта примерного времени чтения статьи.",
    kind: "number",
    unit: "слов/мин",
  },
  "media.max_upload_size_mb": {
    title: "Максимальный размер файла",
    description: "Максимальный размер одного загружаемого файла.",
    kind: "number",
    unit: "МБ",
  },
};

const props = defineProps<{
  setting: SystemSetting;
  canEdit: boolean;
  saving: boolean;
}>();

const emit = defineEmits<{
  save: [payload: UpdateSettingPayload];
}>();

const settingMetadata = computed<SettingMetadata>(() => {
  return (
    metadata[props.setting.key] ?? {
      title: props.setting.key,
      description: "Пользовательская системная настройка.",
      kind: "json",
    }
  );
});

const isKnownValueType = computed(() => {
  if (settingMetadata.value.kind === "text") {
    return typeof props.setting.value === "string";
  }

  if (settingMetadata.value.kind === "number") {
    return (
      typeof props.setting.value === "number" &&
      Number.isFinite(props.setting.value)
    );
  }

  return true;
});

const useJsonEditor = computed(
  () => settingMetadata.value.kind === "json" || !isKnownValueType.value,
);

const textValue = ref("");
const jsonValue = ref("");
const isPublic = ref(props.setting.isPublic);
const parseError = ref("");

function serializeValue(value: unknown): string {
  const serialized = JSON.stringify(value, null, 2);
  return serialized === undefined ? "null" : serialized;
}

function syncDraft() {
  textValue.value =
    typeof props.setting.value === "string" ||
    typeof props.setting.value === "number"
      ? String(props.setting.value)
      : "";

  jsonValue.value = serializeValue(props.setting.value);
  isPublic.value = props.setting.isPublic;
  parseError.value = "";
}

watch(
  () => props.setting,
  () => syncDraft(),
  { immediate: true },
);

const valueChanged = computed(() => {
  if (useJsonEditor.value) {
    return jsonValue.value !== serializeValue(props.setting.value);
  }

  return textValue.value !== String(props.setting.value);
});

const publicChanged = computed(() => isPublic.value !== props.setting.isPublic);

const hasChanges = computed(() => valueChanged.value || publicChanged.value);

const formattedDate = computed(() => {
  const date = new Date(props.setting.updatedAt);

  if (Number.isNaN(date.getTime())) {
    return "Неизвестно";
  }

  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
});

function save() {
  parseError.value = "";

  const payload: UpdateSettingPayload = {};

  if (valueChanged.value) {
    if (useJsonEditor.value) {
      try {
        payload.value = JSON.parse(jsonValue.value) as unknown;
      } catch {
        parseError.value = "Некорректный JSON. Проверьте синтаксис.";
        return;
      }
    } else if (settingMetadata.value.kind === "number") {
      const numericValue = Number(textValue.value);

      if (
        textValue.value.trim() === "" ||
        !Number.isFinite(numericValue) ||
        !Number.isInteger(numericValue) ||
        numericValue < 1
      ) {
        parseError.value = "Укажите целое число больше нуля.";
        return;
      }

      payload.value = numericValue;
    } else {
      if (!textValue.value.trim()) {
        parseError.value = "Поле не должно быть пустым.";
        return;
      }

      payload.value = textValue.value;
    }
  }

  if (publicChanged.value) {
    payload.isPublic = isPublic.value;
  }

  if (Object.keys(payload).length > 0) {
    emit("save", payload);
  }
}

function reset() {
  syncDraft();
}
</script>

<template>
  <article class="setting-card">
    <header class="setting-card__header">
      <div class="setting-card__title">
        <h2>{{ settingMetadata.title }}</h2>
        <p>{{ settingMetadata.description }}</p>
      </div>

      <span
        class="setting-card__visibility"
        :class="{
          'setting-card__visibility--public': setting.isPublic,
        }"
      >
        {{ setting.isPublic ? "Публичная" : "Приватная" }}
      </span>
    </header>

    <div class="setting-card__body">
      <label class="setting-card__label" :for="`setting-${setting.id}`">
        Значение
      </label>

      <div
        v-if="!useJsonEditor && settingMetadata.kind === 'text'"
        class="setting-card__input-wrap"
      >
        <input
          :id="`setting-${setting.id}`"
          v-model="textValue"
          type="text"
          :disabled="!canEdit || saving"
          class="setting-card__input"
        />
      </div>

      <div
        v-else-if="!useJsonEditor && settingMetadata.kind === 'number'"
        class="setting-card__input-row"
      >
        <input
          :id="`setting-${setting.id}`"
          v-model="textValue"
          type="text"
          inputmode="numeric"
          :disabled="!canEdit || saving"
          class="setting-card__input"
        />

        <span class="setting-card__unit">
          {{ settingMetadata.unit }}
        </span>
      </div>

      <SettingValueEditor
        v-else
        v-model="jsonValue"
        :disabled="!canEdit || saving"
      />

      <p v-if="parseError" class="setting-card__error" role="alert">
        {{ parseError }}
      </p>

      <details class="setting-card__technical">
        <summary>Техническая информация</summary>
        <code>{{ setting.key }}</code>
      </details>

      <label class="setting-card__toggle">
        <input
          v-model="isPublic"
          type="checkbox"
          :disabled="!canEdit || saving"
        />

        <span>
          <strong>Публичная настройка</strong>
          <small>
            Метаданные для будущего публичного API. Не открывает доступ к
            настройке для неавторизованных пользователей.
          </small>
        </span>
      </label>
    </div>

    <footer class="setting-card__footer">
      <span>Обновлено: {{ formattedDate }}</span>

      <div v-if="canEdit" class="setting-card__actions">
        <button
          type="button"
          class="setting-card__button setting-card__button--secondary"
          :disabled="!hasChanges || saving"
          @click="reset"
        >
          Сбросить
        </button>

        <button
          type="button"
          class="setting-card__button setting-card__button--primary"
          :disabled="!hasChanges || saving"
          @click="save"
        >
          {{ saving ? "Сохранение..." : "Сохранить" }}
        </button>
      </div>
    </footer>
  </article>
</template>

<style scoped>
.setting-card {
  overflow: hidden;
  border: 1px solid #e9ebf0;
  border-radius: 11px;
  background: #fff;
}

.setting-card__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 15px;
  padding: 17px 19px;
  border-bottom: 1px solid #edf0f4;
}

.setting-card__title {
  min-width: 0;
}

.setting-card__title h2 {
  margin: 0;
  color: #303548;
  font-size: 13px;
  font-weight: 650;
}

.setting-card__title p {
  margin: 6px 0 0;
  color: #858b99;
  font-size: 11px;
  line-height: 1.55;
}

.setting-card__visibility {
  flex: 0 0 auto;
  padding: 5px 8px;
  border-radius: 5px;
  background: #f0f1f4;
  color: #697080;
  font-size: 9px;
  font-weight: 600;
}

.setting-card__visibility--public {
  background: #eaf7ef;
  color: #328052;
}

.setting-card__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 19px;
}

.setting-card__label {
  color: #555b69;
  font-size: 11px;
  font-weight: 600;
}

.setting-card__input-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.setting-card__input-wrap {
  width: 100%;
}

.setting-card__input {
  width: 100%;
  min-width: 0;
  height: 39px;
  padding: 0 11px;
  border: 1px solid #e2e5ec;
  border-radius: 7px;
  outline: none;
  background: #fafbfc;
  color: #34384a;
  font: inherit;
  font-size: 12px;
}

.setting-card__input:focus {
  border-color: #858fca;
  box-shadow: 0 0 0 3px rgb(112 123 169 / 12%);
}

.setting-card__input:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.setting-card__input-row .setting-card__input {
  flex: 1;
}

.setting-card__unit {
  flex: 0 0 auto;
  color: #858b99;
  font-size: 11px;
}

.setting-card__error {
  margin: 0;
  color: #a63e3e;
  font-size: 11px;
}

.setting-card__technical {
  color: #858b99;
  font-size: 10px;
}

.setting-card__technical summary {
  width: fit-content;
  cursor: pointer;
}

.setting-card__technical code {
  display: inline-block;
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: 5px;
  background: #f4f5f7;
  color: #626a7d;
  overflow-wrap: anywhere;
}

.setting-card__toggle {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  cursor: pointer;
}

.setting-card__toggle input {
  width: 15px;
  height: 15px;
  flex: 0 0 15px;
  margin: 2px 0 0;
  accent-color: #59658f;
}

.setting-card__toggle span {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.setting-card__toggle strong {
  color: #454b5c;
  font-size: 11px;
  font-weight: 600;
}

.setting-card__toggle small {
  color: #9298a6;
  font-size: 10px;
  line-height: 1.5;
}

.setting-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 19px;
  border-top: 1px solid #edf0f4;
  background: #fafbfc;
}

.setting-card__footer > span {
  color: #9298a6;
  font-size: 10px;
}

.setting-card__actions {
  display: flex;
  gap: 8px;
}

.setting-card__button {
  min-height: 34px;
  padding: 0 11px;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  font: inherit;
  font-size: 10px;
  font-weight: 600;
}

.setting-card__button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.setting-card__button--secondary {
  border-color: #e3e6ed;
  background: #fff;
  color: #626a7d;
}

.setting-card__button--primary {
  background: #30364a;
  color: #fff;
}

.setting-card__button--primary:hover:not(:disabled) {
  background: #424b68;
}

.setting-card__button:focus-visible {
  outline: 3px solid rgb(112 123 169 / 25%);
  outline-offset: 2px;
}

@media (max-width: 600px) {
  .setting-card__header,
  .setting-card__footer {
    align-items: flex-start;
    flex-direction: column;
  }

  .setting-card__actions {
    width: 100%;
  }

  .setting-card__button {
    flex: 1;
  }
}
</style>
