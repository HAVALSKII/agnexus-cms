<script setup lang="ts">
import { computed, ref, watch } from "vue";

import SettingValueEditor from "./SettingValueEditor.vue";

import type { SystemSetting, UpdateSettingPayload } from "../../types/settings";

const props = defineProps<{
  setting: SystemSetting;
  canEdit: boolean;
  saving: boolean;
}>();

const emit = defineEmits<{
  save: [payload: UpdateSettingPayload];
}>();

function serializeValue(value: unknown): string {
  const serialized = JSON.stringify(value, null, 2);

  return serialized === undefined ? "null" : serialized;
}

const jsonValue = ref(serializeValue(props.setting.value));
const isPublic = ref(props.setting.isPublic);
const parseError = ref("");

watch(
  () => props.setting,
  (setting) => {
    jsonValue.value = serializeValue(setting.value);
    isPublic.value = setting.isPublic;
    parseError.value = "";
  },
);

const valueChanged = computed(
  () => jsonValue.value !== serializeValue(props.setting.value),
);

const publicChanged = computed(() => isPublic.value !== props.setting.isPublic);

const hasChanges = computed(() => valueChanged.value || publicChanged.value);

const formattedDate = computed(() =>
  new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(props.setting.updatedAt)),
);

function save() {
  parseError.value = "";

  const payload: UpdateSettingPayload = {};

  if (valueChanged.value) {
    try {
      payload.value = JSON.parse(jsonValue.value) as unknown;
    } catch {
      parseError.value = "Некорректный JSON. Проверьте синтаксис.";
      return;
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
  jsonValue.value = serializeValue(props.setting.value);
  isPublic.value = props.setting.isPublic;
  parseError.value = "";
}
</script>

<template>
  <article class="setting-card">
    <header class="setting-card__header">
      <div>
        <h2>{{ setting.key }}</h2>
        <span class="setting-card__id">ID: {{ setting.id }}</span>
      </div>

      <span
        class="setting-card__visibility"
        :class="{
          'setting-card__visibility--public': setting.isPublic,
        }"
      >
        {{ setting.isPublic ? "Публичная метка" : "Приватная метка" }}
      </span>
    </header>

    <div class="setting-card__body">
      <label class="setting-card__label">Значение (JSON)</label>

      <SettingValueEditor v-model="jsonValue" :disabled="!canEdit || saving" />

      <p v-if="parseError" class="setting-card__error" role="alert">
        {{ parseError }}
      </p>

      <label class="setting-card__toggle">
        <input
          v-model="isPublic"
          type="checkbox"
          :disabled="!canEdit || saving"
        />

        <span>
          <strong>Отметить как публичную</strong>
          <small>
            Метаданные для будущего публичного API. Само по себе это не
            открывает настройку для неавторизованных пользователей.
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

.setting-card__header h2 {
  margin: 0 0 6px;
  color: #303548;
  font-size: 13px;
  font-weight: 650;
  overflow-wrap: anywhere;
}

.setting-card__id {
  color: #a0a5b0;
  font-size: 10px;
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
  padding: 18px 19px;
}

.setting-card__label {
  color: #555b69;
  font-size: 11px;
  font-weight: 600;
}

.setting-card__error {
  margin: 0;
  color: #a63e3e;
  font-size: 11px;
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
