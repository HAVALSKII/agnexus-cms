<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";

import ContentActionConfirmModal from "../components/content/ContentActionConfirmModal.vue";
import { ApiRequestError } from "../services/api";
import { mediaService } from "../services/media.service";
import { useAuthStore } from "../stores/auth.store";

import type { MediaItem } from "../types/media";

const authStore = useAuthStore();

const media = ref<MediaItem[]>([]);
const loading = ref(false);
const uploading = ref(false);
const saving = ref(false);
const deleting = ref(false);

const errorMessage = ref("");
const successMessage = ref("");

const search = ref("");
const appliedSearch = ref("");

const page = ref(1);
const limit = 20;
const total = ref(0);
const totalPages = ref(0);

const selectedMedia = ref<MediaItem | null>(null);
const previewMedia = ref<MediaItem | null>(null);
const editingMedia = ref<MediaItem | null>(null);

const altText = ref("");
const deleteModalOpen = ref(false);

const imageUrls = ref<Record<string, string>>({});
const imageErrors = ref<string[]>([]);

const canRead = computed(() => authStore.hasPermission("media.read"));

const canUpload = computed(() => authStore.hasPermission("media.upload"));

const canDelete = computed(() => authStore.hasPermission("media.delete"));

const canEditAlt = canUpload;

const paginationLabel = computed(() => {
  if (total.value === 0) {
    return "Файлы не найдены";
  }

  return `Страница ${page.value} из ${Math.max(totalPages.value, 1)}`;
});

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 403) {
      return "Недостаточно прав для выполнения операции.";
    }

    if (error.status === 404) {
      return "Файл не найден. Возможно, он был удалён.";
    }

    if (error.status === 413) {
      return "Размер файла превышает допустимый.";
    }

    return error.message || "Ошибка при обращении к серверу.";
  }

  return error instanceof Error
    ? error.message
    : "Произошла непредвиденная ошибка.";
}

function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} Б`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} КБ`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function revokeImageUrl(id: string): void {
  const url = imageUrls.value[id];

  if (url) {
    URL.revokeObjectURL(url);

    const next = { ...imageUrls.value };
    delete next[id];
    imageUrls.value = next;
  }
}

async function loadImage(item: MediaItem): Promise<void> {
  if (imageUrls.value[item.id] || imageErrors.value.includes(item.id)) {
    return;
  }

  try {
    const response = await fetch(mediaService.getFileUrl(item.id), {
      credentials: "include",
    });

    if (!response.ok) {
      throw new Error("Image loading failed");
    }

    const blob = await response.blob();

    if (!blob.type.startsWith("image/")) {
      throw new Error("Invalid image response");
    }

    imageUrls.value = {
      ...imageUrls.value,
      [item.id]: URL.createObjectURL(blob),
    };
  } catch {
    imageErrors.value = [...imageErrors.value, item.id];
  }
}

function cleanupImageUrls(): void {
  Object.values(imageUrls.value).forEach((url) => {
    URL.revokeObjectURL(url);
  });

  imageUrls.value = {};
}

async function loadMedia(): Promise<void> {
  if (!canRead.value) {
    return;
  }

  loading.value = true;
  errorMessage.value = "";

  try {
    const result = await mediaService.getAll({
      page: page.value,
      limit,
      search: appliedSearch.value,
    });

    media.value = result.items;
    total.value = result.total;
    totalPages.value = result.totalPages;

    cleanupImageUrls();
    imageErrors.value = [];

    await Promise.all(result.items.map(loadImage));
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

function applySearch(): void {
  appliedSearch.value = search.value.trim();
  page.value = 1;

  void loadMedia();
}

function clearSearch(): void {
  search.value = "";
  appliedSearch.value = "";
  page.value = 1;

  void loadMedia();
}

function changePage(nextPage: number): void {
  if (loading.value || nextPage < 1 || nextPage > totalPages.value) {
    return;
  }

  page.value = nextPage;
  void loadMedia();
}

function openPreview(item: MediaItem): void {
  previewMedia.value = item;
}

function closePreview(): void {
  previewMedia.value = null;
}

function openAltEditor(item: MediaItem): void {
  if (!canEditAlt.value) {
    return;
  }

  editingMedia.value = item;
  altText.value = item.altText ?? "";
}

function closeAltEditor(): void {
  if (saving.value) {
    return;
  }

  editingMedia.value = null;
  altText.value = "";
}

async function saveAltText(): Promise<void> {
  if (!editingMedia.value || !canEditAlt.value || saving.value) {
    return;
  }

  saving.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    const updated = await mediaService.update(editingMedia.value.id, {
      altText: altText.value.trim() || null,
    });

    const index = media.value.findIndex((item) => item.id === updated.id);

    if (index !== -1) {
      media.value[index] = updated;
    }

    if (previewMedia.value?.id === updated.id) {
      previewMedia.value = updated;
    }

    editingMedia.value = null;
    altText.value = "";
    successMessage.value = "ALT-текст успешно обновлён.";
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    saving.value = false;
  }
}

function handleFileSelection(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];

  if (!file || !canUpload.value || uploading.value) {
    input.value = "";
    return;
  }

  void uploadFile(file);
  input.value = "";
}

async function uploadFile(file: File): Promise<void> {
  if (!canUpload.value || uploading.value) {
    return;
  }

  const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];

  if (!allowedTypes.includes(file.type)) {
    errorMessage.value = "Поддерживаются только JPEG, PNG, GIF и WebP.";
    return;
  }

  uploading.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    await mediaService.upload(file);

    successMessage.value = `Файл «${file.name}» успешно загружен.`;

    page.value = 1;
    await loadMedia();
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    uploading.value = false;
  }
}

function requestDelete(item: MediaItem): void {
  if (!canDelete.value || deleting.value) {
    return;
  }

  selectedMedia.value = item;
  deleteModalOpen.value = true;
}


async function confirmDelete(): Promise<void> {
  if (!selectedMedia.value || !canDelete.value || deleting.value) {
    return;
  }

  deleting.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  const item = selectedMedia.value;

  try {
    await mediaService.remove(item.id);

    revokeImageUrl(item.id);

    if (previewMedia.value?.id === item.id) {
      previewMedia.value = null;
    }

    deleteModalOpen.value = false;
    selectedMedia.value = null;

    successMessage.value = `Файл «${item.originalName}» удалён.`;

    if (media.value.length === 1 && page.value > 1) {
      page.value -= 1;
    }

    await loadMedia();
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    deleting.value = false;
  }
}

function handleWindowKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    closePreview();
  }
}

watch(
  () => previewMedia.value,
  (value) => {
    if (value) {
      window.addEventListener("keydown", handleWindowKeydown);
    } else {
      window.removeEventListener("keydown", handleWindowKeydown);
    }
  },
);

onMounted(() => {
  void loadMedia();
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleWindowKeydown);
  cleanupImageUrls();
});
</script>

<template>
  <section class="media-page">
    <header class="media-page__header">
      <div>
        <span class="media-page__eyebrow">УПРАВЛЕНИЕ ФАЙЛАМИ</span>
        <h1>Медиатека</h1>
        <p>Изображения, загруженные в AG NEXUS CMS.</p>
      </div>

      <label
        v-if="canUpload"
        class="media-page__upload"
        :class="{ 'is-loading': uploading }"
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          :disabled="uploading"
          @change="handleFileSelection"
        />
        <span>{{ uploading ? "Загрузка..." : "+ Загрузить изображение" }}</span>
      </label>
    </header>

    <div v-if="!canRead" class="media-page__state media-page__state--error">
      У вашей учётной записи нет разрешения media.read.
    </div>

    <template v-else>
      <div
        v-if="successMessage"
        class="media-page__alert media-page__alert--success"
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
        class="media-page__alert media-page__alert--error"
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

      <form class="media-page__toolbar" @submit.prevent="applySearch">
        <label class="media-page__search">
          <span aria-hidden="true">⌕</span>
          <input
            v-model="search"
            type="search"
            placeholder="Поиск по имени файла..."
            aria-label="Поиск медиафайлов"
          />
        </label>

        <button class="media-page__button" type="submit" :disabled="loading">
          Найти
        </button>

        <button
          v-if="search || appliedSearch"
          class="media-page__button media-page__button--text"
          type="button"
          @click="clearSearch"
        >
          Сбросить
        </button>

        <span class="media-page__count"> Всего файлов: {{ total }} </span>
      </form>

      <div v-if="loading && media.length === 0" class="media-page__state">
        Загрузка медиатеки...
      </div>

      <div v-else-if="!loading && media.length === 0" class="media-page__state">
        {{
          appliedSearch
            ? "По вашему запросу ничего не найдено."
            : "Медиатека пока пуста. Загрузите первое изображение."
        }}
      </div>

      <div v-else class="media-page__grid">
        <article v-for="item in media" :key="item.id" class="media-card">
          <button
            class="media-card__preview"
            type="button"
            :aria-label="`Открыть ${item.originalName}`"
            @click="openPreview(item)"
          >
            <img
              v-if="imageUrls[item.id]"
              :src="imageUrls[item.id]"
              :alt="item.altText || item.originalName"
            />

            <span v-else class="media-card__placeholder">
              {{
                imageErrors.includes(item.id)
                  ? "Ошибка загрузки"
                  : "Загрузка..."
              }}
            </span>
          </button>

          <div class="media-card__body">
            <strong class="media-card__name" :title="item.originalName">
              {{ item.originalName }}
            </strong>

            <div class="media-card__meta">
              <span>{{ formatSize(item.sizeBytes) }}</span>
              <span>{{ formatDate(item.createdAt) }}</span>
            </div>

            <div class="media-card__alt">
              <span>ALT:</span>
              <span>{{ item.altText || "Не задан" }}</span>
            </div>

            <div class="media-card__actions">
              <button
                v-if="canEditAlt"
                type="button"
                @click="openAltEditor(item)"
              >
                ALT-текст
              </button>

              <button
                v-if="canDelete"
                type="button"
                class="is-danger"
                @click="requestDelete(item)"
              >
                Удалить
              </button>
            </div>
          </div>
        </article>
      </div>

      <footer v-if="totalPages > 1" class="media-page__pagination">
        <button
          type="button"
          :disabled="loading || page <= 1"
          @click="changePage(page - 1)"
        >
          Назад
        </button>

        <span>{{ paginationLabel }}</span>

        <button
          type="button"
          :disabled="loading || page >= totalPages"
          @click="changePage(page + 1)"
        >
          Далее
        </button>
      </footer>

      <p v-if="!canUpload" class="media-page__permission-note">
        У вас есть доступ только к просмотру медиатеки.
      </p>
    </template>

    <div
      v-if="previewMedia"
      class="media-preview"
      role="dialog"
      aria-modal="true"
      aria-label="Просмотр изображения"
      @click.self="closePreview"
    >
      <div class="media-preview__panel">
        <button
          type="button"
          class="media-preview__close"
          aria-label="Закрыть"
          @click="closePreview"
        >
          ×
        </button>

        <img
          v-if="imageUrls[previewMedia.id]"
          :src="imageUrls[previewMedia.id]"
          :alt="previewMedia.altText || previewMedia.originalName"
        />

        <div class="media-preview__details">
          <strong>{{ previewMedia.originalName }}</strong>
          <span>{{ formatSize(previewMedia.sizeBytes) }}</span>
          <span>ALT: {{ previewMedia.altText || "Не задан" }}</span>
        </div>

        <button
          v-if="canEditAlt"
          type="button"
          class="media-page__button"
          @click="openAltEditor(previewMedia)"
        >
          Изменить ALT-текст
        </button>
      </div>
    </div>

    <div
      v-if="editingMedia"
      class="media-editor"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-editor-title"
      @click.self="closeAltEditor"
    >
      <form class="media-editor__panel" @submit.prevent="saveAltText">
        <h2 id="media-editor-title">ALT-текст изображения</h2>

        <p>{{ editingMedia.originalName }}</p>

        <label>
          Описание изображения
          <textarea
            v-model="altText"
            rows="4"
            maxlength="1000"
            placeholder="Например: Главный экран сайта AG NEXUS"
          />
        </label>

        <span class="media-editor__hint">
          Оставьте поле пустым, если изображение декоративное.
        </span>

        <div class="media-editor__actions">
          <button
            type="button"
            class="media-page__button media-page__button--secondary"
            :disabled="saving"
            @click="closeAltEditor"
          >
            Отмена
          </button>

          <button type="submit" class="media-page__button" :disabled="saving">
            {{ saving ? "Сохранение..." : "Сохранить" }}
          </button>
        </div>
      </form>
    </div>

    <ContentActionConfirmModal
      v-model="deleteModalOpen"
      title="Удалить изображение?"
      description="Файл будет удалён из медиатеки. Если изображение используется в материалах, сервер запретит удаление."
      :item-title="selectedMedia?.originalName ?? ''"
      confirm-label="Удалить файл"
      variant="danger"
      :loading="deleting"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped>
.media-page {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 20px;
}

.media-page__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.media-page__eyebrow {
  display: block;
  margin-bottom: 8px;
  color: #7882b3;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.2px;
}

.media-page__header h1 {
  margin: 0;
  color: #252a38;
  font-size: 23px;
  font-weight: 650;
}

.media-page__header p {
  margin: 7px 0 0;
  color: #858b99;
  font-size: 12px;
}

.media-page__upload {
  display: inline-flex;
  min-height: 39px;
  align-items: center;
  justify-content: center;
  padding: 0 15px;
  border-radius: 7px;
  background: #30364a;
  color: white;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
}

.media-page__upload input {
  display: none;
}

.media-page__upload.is-loading {
  cursor: wait;
  opacity: 0.6;
}

.media-page__toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: white;
}

.media-page__search {
  position: relative;
  display: flex;
  min-width: 180px;
  height: 38px;
  flex: 1;
  align-items: center;
}

.media-page__search > span {
  position: absolute;
  left: 12px;
  color: #9298a6;
  font-size: 21px;
}

.media-page__search input {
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

.media-page__search input:focus,
.media-editor textarea:focus {
  border-color: #858fca;
  box-shadow: 0 0 0 3px rgb(112 123 169 / 12%);
}

.media-page__button {
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  justify-content: center;
  padding: 0 13px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: #30364a;
  color: white;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
}

.media-page__button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.media-page__button--secondary {
  border-color: #e3e6ed;
  background: white;
  color: #626a7d;
}

.media-page__button--text {
  background: transparent;
  color: #707ba9;
}

.media-page__count {
  flex: 0 0 auto;
  color: #9298a6;
  font-size: 10px;
}

.media-page__state {
  display: grid;
  min-height: 180px;
  place-items: center;
  padding: 25px;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: white;
  color: #9298a6;
  font-size: 12px;
  text-align: center;
}

.media-page__state--error {
  border-color: #f0d1d1;
  background: #fff5f5;
  color: #a63e3e;
}

.media-page__alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid;
  border-radius: 8px;
  font-size: 12px;
}

.media-page__alert button {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 19px;
}

.media-page__alert--success {
  border-color: #cce8d7;
  background: #f1faf4;
  color: #287348;
}

.media-page__alert--error {
  border-color: #f0d1d1;
  background: #fff5f5;
  color: #a63e3e;
}

.media-page__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 15px;
}

.media-card {
  min-width: 0;
  overflow: hidden;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: white;
}

.media-card__preview {
  display: grid;
  width: 100%;
  aspect-ratio: 4 / 3;
  place-items: center;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: #f2f3f7;
  cursor: zoom-in;
}

.media-card__preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.media-card__placeholder {
  color: #9298a6;
  font-size: 10px;
}

.media-card__body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
}

.media-card__name {
  overflow: hidden;
  color: #34384a;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-card__meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: #9298a6;
  font-size: 9px;
}

.media-card__alt {
  display: flex;
  gap: 5px;
  overflow-wrap: anywhere;
  color: #737989;
  font-size: 9px;
}

.media-card__alt span:first-child {
  flex: 0 0 auto;
  color: #a0a5b2;
}

.media-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: 9px;
  border-top: 1px solid #eff0f4;
}

.media-card__actions button {
  min-height: 29px;
  padding: 0 8px;
  border: 1px solid #e3e6ed;
  border-radius: 5px;
  background: white;
  color: #626a7d;
  cursor: pointer;
  font: inherit;
  font-size: 9px;
}

.media-card__actions button.is-danger {
  border-color: #f0dddd;
  color: #a45b5b;
}

.media-page__pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  padding: 12px;
  color: #858b99;
  font-size: 11px;
}

.media-page__pagination button {
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid #e3e6ed;
  border-radius: 6px;
  background: white;
  color: #596074;
  cursor: pointer;
  font: inherit;
}

.media-page__pagination button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.media-page__permission-note {
  margin: 0;
  color: #9298a6;
  font-size: 10px;
}

.media-preview,
.media-editor {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgb(20 24 36 / 65%);
}

.media-preview__panel,
.media-editor__panel {
  position: relative;
  width: min(760px, 100%);
  max-height: 90vh;
  overflow: auto;
  padding: 20px;
  border-radius: 12px;
  background: white;
  box-shadow: 0 20px 70px rgb(15 20 35 / 25%);
}

.media-preview__panel > img {
  display: block;
  max-width: 100%;
  max-height: 65vh;
  margin: 0 auto;
  object-fit: contain;
}

.media-preview__close {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 1;
  width: 32px;
  height: 32px;
  border: 1px solid #e3e6ed;
  border-radius: 7px;
  background: white;
  color: #626a7d;
  cursor: pointer;
  font-size: 20px;
}

.media-preview__details {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 16px 0;
  color: #858b99;
  font-size: 11px;
}

.media-preview__details strong {
  color: #34384a;
}

.media-editor__panel {
  width: min(460px, 100%);
}

.media-editor__panel h2 {
  margin: 0 0 8px;
  color: #303447;
  font-size: 17px;
}

.media-editor__panel > p {
  margin: 0 0 20px;
  color: #858b99;
  font-size: 11px;
  overflow-wrap: anywhere;
}

.media-editor__panel label {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: #555b69;
  font-size: 11px;
  font-weight: 600;
}

.media-editor__panel textarea {
  width: 100%;
  resize: vertical;
  padding: 10px;
  border: 1px solid #e2e5ec;
  border-radius: 7px;
  outline: none;
  color: #34384a;
  font: inherit;
  font-size: 12px;
  font-weight: 400;
}

.media-editor__hint {
  display: block;
  margin-top: 8px;
  color: #9298a6;
  font-size: 10px;
}

.media-editor__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}

@media (max-width: 1100px) {
  .media-page__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 760px) {
  .media-page__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .media-page__toolbar {
    flex-wrap: wrap;
  }

  .media-page__search {
    flex-basis: 100%;
  }
}

@media (max-width: 520px) {
  .media-page__header {
    align-items: stretch;
    flex-direction: column;
  }

  .media-page__upload {
    width: 100%;
  }

  .media-page__grid {
    grid-template-columns: 1fr;
  }

  .media-card__preview {
    aspect-ratio: 16 / 9;
  }

  .media-page__pagination {
    gap: 10px;
    font-size: 10px;
  }
}
</style>
