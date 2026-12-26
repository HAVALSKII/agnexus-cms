<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import SettingCard from "../components/settings/SettingCard.vue";
import { ApiRequestError } from "../services/api";
import { settingsService } from "../services/settings.service";
import { useAuthStore } from "../stores/auth.store";

import type { SystemSetting, UpdateSettingPayload } from "../types/settings";

const authStore = useAuthStore();

const settings = ref<SystemSetting[]>([]);
const loading = ref(false);
const errorMessage = ref("");
const successMessage = ref("");
const savingKey = ref<string | null>(null);
const search = ref("");

const canRead = computed(() => authStore.hasPermission("settings.read"));

const canManage = computed(() => authStore.hasPermission("settings.manage"));

const filteredSettings = computed(() => {
  const query = search.value.trim().toLowerCase();

  if (!query) {
    return settings.value;
  }

  return settings.value.filter((setting) =>
    setting.key.toLowerCase().includes(query),
  );
});

const settingGroups = computed(() => {
  const groups = [
    { title: "Основные настройки сайта", prefix: "site." },
    { title: "Настройки контента", prefix: "content." },
    { title: "Настройки медиафайлов", prefix: "media." },
  ];

  const result = groups.map((group) => ({
    title: group.title,
    settings: filteredSettings.value.filter((setting) =>
      setting.key.startsWith(group.prefix),
    ),
  }));

  const knownKeys = groups.map((group) => group.prefix);

  const otherSettings = filteredSettings.value.filter(
    (setting) => !knownKeys.some((prefix) => setting.key.startsWith(prefix)),
  );

  if (otherSettings.length > 0) {
    result.push({
      title: "Другие настройки",
      settings: otherSettings,
    });
  }

  return result.filter((group) => group.settings.length > 0);
});

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 403) {
      return "Недостаточно прав для выполнения операции.";
    }

    if (error.status === 404) {
      return "Настройка не найдена. Возможно, она была удалена.";
    }

    return error.message || "Ошибка при обращении к серверу.";
  }

  return error instanceof Error
    ? error.message
    : "Произошла непредвиденная ошибка.";
}

async function loadSettings() {
  if (!canRead.value) {
    return;
  }

  loading.value = true;
  errorMessage.value = "";

  try {
    settings.value = await settingsService.getAll();
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

async function saveSetting(
  setting: SystemSetting,
  payload: UpdateSettingPayload,
) {
  if (!canManage.value || savingKey.value) {
    return;
  }

  savingKey.value = setting.key;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    const updatedSetting = await settingsService.update(setting.key, payload);

    const index = settings.value.findIndex((item) => item.key === setting.key);

    if (index !== -1) {
      settings.value[index] = updatedSetting;
    }

    successMessage.value = `Настройка «${setting.key}» успешно обновлена.`;
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    savingKey.value = null;
  }
}

onMounted(() => {
  void loadSettings();
});
</script>

<template>
  <section class="settings-page">
    <header class="settings-page__header">
      <div>
        <span class="settings-page__eyebrow"> КОНФИГУРАЦИЯ СИСТЕМЫ </span>

        <h1>Настройки</h1>

        <p>
          Управление зарегистрированными системными настройками AG NEXUS CMS.
        </p>
      </div>

      <button
        v-if="canRead"
        type="button"
        class="settings-page__refresh"
        :disabled="loading"
        @click="loadSettings"
      >
        {{ loading ? "Загрузка..." : "Обновить" }}
      </button>
    </header>

    <div
      v-if="!canRead"
      class="settings-page__state settings-page__state--error"
    >
      У вашей учётной записи нет разрешения settings.read.
    </div>

    <template v-else>
      <div
        v-if="successMessage"
        class="settings-page__alert settings-page__alert--success"
        role="status"
      >
        <span>{{ successMessage }}</span>

        <button
          type="button"
          aria-label="Закрыть сообщение"
          @click="successMessage = ''"
        >
          ×
        </button>
      </div>

      <div
        v-if="errorMessage"
        class="settings-page__alert settings-page__alert--error"
        role="alert"
      >
        <span>{{ errorMessage }}</span>

        <button
          type="button"
          aria-label="Закрыть сообщение"
          @click="errorMessage = ''"
        >
          ×
        </button>
      </div>

      <div class="settings-page__toolbar">
        <label class="settings-page__search">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path d="m16 16 4 4" />
          </svg>

          <input
            v-model="search"
            type="search"
            placeholder="Поиск по ключу настройки..."
            aria-label="Поиск настроек"
          />
        </label>

        <span class="settings-page__count">
          Найдено: {{ filteredSettings.length }}
        </span>
      </div>

      <div v-if="loading && settings.length === 0" class="settings-page__state">
        Загрузка настроек...
      </div>

      <div
        v-else-if="!loading && filteredSettings.length === 0"
        class="settings-page__state"
      >
        {{
          settings.length === 0
            ? "Зарегистрированных настроек пока нет."
            : "Настройки по заданному запросу не найдены."
        }}
      </div>

      <div v-else class="settings-page__groups">
        <section
          v-for="group in settingGroups"
          :key="group.title"
          class="settings-page__group"
        >
          <h2 class="settings-page__group-title">
            {{ group.title }}
          </h2>

          <div class="settings-page__list">
            <SettingCard
              v-for="setting in group.settings"
              :key="setting.id"
              :setting="setting"
              :can-edit="canManage"
              :saving="savingKey === setting.key"
              @save="saveSetting(setting, $event)"
            />
          </div>
        </section>
      </div>

      <p v-if="!canManage" class="settings-page__permission-note">
        Просмотр доступен в режиме чтения. Для изменения настроек требуется
        разрешение settings.manage.
      </p>
    </template>
  </section>
</template>

<style scoped>
.settings-page {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 20px;
}

.settings-page__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.settings-page__eyebrow {
  display: block;
  margin-bottom: 8px;
  color: #7882b3;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.2px;
}

.settings-page__header h1 {
  margin: 0;
  color: #252a38;
  font-size: 23px;
  font-weight: 650;
  letter-spacing: -0.5px;
}

.settings-page__header p {
  margin: 7px 0 0;
  color: #858b99;
  font-size: 12px;
  line-height: 1.6;
}

.settings-page__refresh {
  min-height: 37px;
  padding: 0 13px;
  border: 1px solid #e3e6ed;
  border-radius: 7px;
  background: #fff;
  color: #626a7d;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
}

.settings-page__refresh:disabled {
  cursor: wait;
  opacity: 0.55;
}

.settings-page__toolbar {
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 13px;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: #fff;
}

.settings-page__search {
  position: relative;
  display: flex;
  min-width: 180px;
  height: 38px;
  flex: 1;
  align-items: center;
}

.settings-page__search svg {
  position: absolute;
  left: 11px;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: #969cab;
  stroke-width: 1.7;
  pointer-events: none;
}

.settings-page__search input {
  width: 100%;
  height: 38px;
  padding: 0 12px 0 36px;
  border: 1px solid #e2e5ec;
  border-radius: 7px;
  outline: none;
  color: #34384a;
  font: inherit;
  font-size: 11px;
}

.settings-page__search input:focus {
  border-color: #858fca;
  box-shadow: 0 0 0 3px rgb(112 123 169 / 12%);
}

.settings-page__count {
  flex: 0 0 auto;
  color: #9298a6;
  font-size: 10px;
}

.settings-page__groups {
  display: flex;
  flex-direction: column;
  gap: 26px;
}

.settings-page__group {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.settings-page__group-title {
  margin: 0;
  color: #454b5c;
  font-size: 14px;
  font-weight: 650;
}

.settings-page__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.settings-page__state {
  display: grid;
  min-height: 160px;
  place-items: center;
  padding: 25px;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: #fff;
  color: #9298a6;
  font-size: 12px;
  text-align: center;
}

.settings-page__state--error {
  border-color: #f0d1d1;
  background: #fff5f5;
  color: #a63e3e;
}

.settings-page__alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid;
  border-radius: 8px;
  font-size: 12px;
}

.settings-page__alert button {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 19px;
}

.settings-page__alert--success {
  border-color: #cce8d7;
  background: #f1faf4;
  color: #287348;
}

.settings-page__alert--error {
  border-color: #f0d1d1;
  background: #fff5f5;
  color: #a63e3e;
}

.settings-page__permission-note {
  margin: 0;
  color: #9298a6;
  font-size: 10px;
  line-height: 1.5;
}

@media (max-width: 600px) {
  .settings-page__header {
    align-items: flex-start;
    flex-direction: column;
  }

  .settings-page__refresh {
    width: 100%;
  }

  .settings-page__toolbar {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>
