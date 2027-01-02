<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import ContentActionConfirmModal from "../components/content/ContentActionConfirmModal.vue";
import ContentFormModal from "../components/content/ContentFormModal.vue";
import { contentService } from "../services/content.service";
import { ApiRequestError } from "../services/api";
import { useAuthStore } from "../stores/auth.store";
import type {
  ContentItem,
  ContentStatus,
  ContentType,
  ContentLifecycleAction,
} from "../types/content";

const authStore = useAuthStore();
const route = useRoute();
const router = useRouter();

const items = ref<ContentItem[]>([]);
const loading = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

const search = ref("");
const initialType = route.query.type;
const selectedType = ref<ContentType | "">(
  initialType === "ARTICLE" || initialType === "NEWS" ? initialType : "",
);
const selectedCategoryId = computed(() =>
  typeof route.query.categoryId === "string" ? route.query.categoryId : "",
);
const selectedCategoryName = computed(() =>
  typeof route.query.categoryName === "string" ? route.query.categoryName : "",
);
const selectedStatus = ref<ContentStatus | "">("");

const page = ref(1);
const limit = ref(20);
const total = ref(0);
const totalPages = ref(0);

const showForm = ref(false);
const editingContentId = ref<string | null>(null);

const pendingAction = ref<{
  item: ContentItem;
  action: ContentLifecycleAction;
} | null>(null);

const actionConfirmOpen = ref(false);
const actionConfirmLoading = ref(false);

const pendingDeleteItem = ref<ContentItem | null>(null);
const deleteConfirmOpen = ref(false);
const deleteConfirmLoading = ref(false);

const canReadContent = computed(() => authStore.hasPermission("content.read"));

const canCreateContent = computed(() =>
  authStore.hasPermission("content.create"),
);

const canUpdateContent = computed(() =>
  authStore.hasPermission("content.update"),
);

const canPublishContent = computed(() =>
  authStore.hasPermission("content.publish"),
);

const canDeleteContent = computed(() =>
  authStore.hasPermission("content.delete"),
);
const hasActiveFilters = computed(() =>
  Boolean(
    search.value ||
    selectedType.value ||
    selectedStatus.value ||
    selectedCategoryId.value,
  ),
);

const statusLabels: Record<ContentStatus, string> = {
  DRAFT: "Черновик",
  REVIEW: "На проверке",
  SCHEDULED: "Запланирован",
  PUBLISHED: "Опубликован",
  ARCHIVED: "В архиве",
};

const typeLabels: Record<ContentType, string> = {
  ARTICLE: "Статья",
  NEWS: "Новость",
};

const actionConfirmConfig = computed(() => {
  if (!pendingAction.value) {
    return {
      title: "",
      description: "",
      confirmLabel: "Подтвердить",
      variant: "default" as const,
    };
  }

  switch (pendingAction.value.action) {
    case "restore":
      return {
        title: "Восстановить материал?",
        description:
          "Материал будет возвращён в черновики. После восстановления его можно будет редактировать и повторно опубликовать.",
        confirmLabel: "Восстановить",
        variant: "default" as const,
      };

    case "archive":
      return {
        title: "Переместить в архив?",
        description:
          "Материал будет снят с публикации и перемещён в архив. Его можно будет восстановить позднее.",
        confirmLabel: "Переместить в архив",
        variant: "danger" as const,
      };

    case "unpublish":
      return {
        title: "Снять с публикации?",
        description:
          "Материал перестанет отображаться на публичной стороне сайта и вернётся в черновики.",
        confirmLabel: "Снять с публикации",
        variant: "danger" as const,
      };

    default:
      return {
        title: "",
        description: "",
        confirmLabel: "Подтвердить",
        variant: "default" as const,
      };
  }
});

let searchTimeout: ReturnType<typeof setTimeout> | undefined;
let successTimeout: ReturnType<typeof setTimeout> | undefined;

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function getStatusClass(status: ContentStatus): string {
  return `content-status--${status.toLowerCase()}`;
}

function showSuccess(message: string) {
  successMessage.value = message;

  if (successTimeout) clearTimeout(successTimeout);

  successTimeout = setTimeout(() => {
    successMessage.value = "";
  }, 4000);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 403) {
      return "Недостаточно прав для выполнения операции.";
    }

    if (error.status === 404) {
      return "Материал не найден. Возможно, он был удалён.";
    }

    if (error.status === 409) {
      return (
        error.message || "Операция конфликтует с текущим состоянием материала."
      );
    }

    return error.message || "Ошибка при обращении к серверу.";
  }

  return error instanceof Error
    ? error.message
    : "Произошла непредвиденная ошибка.";
}

function openPreview(contentId: string): void {
  if (!canReadContent.value) return;

  void router.push({
    name: "content-preview",
    params: { id: contentId },
  });
}

async function loadContent() {
  loading.value = true;
  errorMessage.value = "";

  try {
    const response = await contentService.getAll({
      page: page.value,
      limit: limit.value,
      search: search.value.trim() || undefined,
      type: selectedType.value || undefined,
      status: selectedStatus.value || undefined,
      categoryId: selectedCategoryId.value || undefined,
    });

    items.value = response.items;
    total.value = response.pagination.total;
    totalPages.value = response.pagination.totalPages;
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

function openCreateForm() {
  editingContentId.value = null;
  showForm.value = true;
}

function openEditForm(contentId: string) {
  editingContentId.value = contentId;
  showForm.value = true;
}

function handleFormSaved() {
  const isEditing = Boolean(editingContentId.value);

  showForm.value = false;
  editingContentId.value = null;

  showSuccess(
    isEditing ? "Материал успешно обновлён." : "Материал успешно создан.",
  );

  page.value = 1;
  void loadContent();
}

function resetFilters() {
  search.value = "";
  selectedType.value = "";
  selectedStatus.value = "";
  page.value = 1;

  void router.replace({
    name: "content",
    query: {},
  });
}

function clearCategoryFilter() {
  const query = { ...route.query };
  delete query.categoryId;
  delete query.categoryName;

  page.value = 1;
  void router.replace({ name: "content", query });
}

function closeActionConfirm(): void {
  if (actionConfirmLoading.value) return;

  actionConfirmOpen.value = false;
  pendingAction.value = null;
}

async function executeLifecycleAction(
  item: ContentItem,
  action: ContentLifecycleAction,
): Promise<void> {
  errorMessage.value = "";

  try {
    switch (action) {
      case "submit-review":
        await contentService.submitReview(item.id);
        break;

      case "return-to-draft":
        await contentService.returnToDraft(item.id);
        break;

      case "publish":
        await contentService.publish(item.id);
        break;

      case "unpublish":
        await contentService.unpublish(item.id);
        break;

      case "archive":
        await contentService.archive(item.id);
        break;

      case "restore":
        await contentService.restore(item.id);
        break;
    }

    showSuccess(
      action === "restore"
        ? "Материал восстановлен и возвращён в черновики."
        : "Статус материала успешно изменён.",
    );

    actionConfirmOpen.value = false;
    pendingAction.value = null;

    await loadContent();
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
    actionConfirmOpen.value = false;
    pendingAction.value = null;
  } finally {
    actionConfirmLoading.value = false;
  }
}

function runLifecycleAction(
  item: ContentItem,
  action: ContentLifecycleAction,
): void {
  if (action === "archive" || action === "unpublish" || action === "restore") {
    pendingAction.value = { item, action };
    actionConfirmOpen.value = true;
    return;
  }

  void executeLifecycleAction(item, action);
}

async function confirmLifecycleAction(): Promise<void> {
  if (!pendingAction.value || actionConfirmLoading.value) return;

  actionConfirmLoading.value = true;

  await executeLifecycleAction(
    pendingAction.value.item,
    pendingAction.value.action,
  );
}

function requestDelete(item: ContentItem): void {
  if (!canDeleteContent.value) return;

  pendingDeleteItem.value = item;
  deleteConfirmOpen.value = true;
}

function closeDeleteConfirm(): void {
  if (deleteConfirmLoading.value) return;

  deleteConfirmOpen.value = false;
  pendingDeleteItem.value = null;
}

async function confirmDelete(): Promise<void> {
  const item = pendingDeleteItem.value;

  if (!item || deleteConfirmLoading.value) return;

  deleteConfirmLoading.value = true;
  errorMessage.value = "";

  try {
    await contentService.remove(item.id);

    deleteConfirmOpen.value = false;
    pendingDeleteItem.value = null;

    showSuccess("Материал перемещён в удалённые.");

    if (items.value.length === 1 && page.value > 1) {
      page.value -= 1;
    }

    await loadContent();
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
    deleteConfirmOpen.value = false;
    pendingDeleteItem.value = null;
  } finally {
    deleteConfirmLoading.value = false;
  }
}

function canRunAction(
  item: ContentItem,
  action: ContentLifecycleAction,
): boolean {
  switch (action) {
    case "submit-review":
    case "return-to-draft":
      return (
        canUpdateContent.value &&
        (item.status === "DRAFT" || item.status === "REVIEW")
      );

    case "publish":
      return (
        canPublishContent.value &&
        (item.status === "DRAFT" || item.status === "REVIEW")
      );

    case "unpublish":
      return canPublishContent.value && item.status === "PUBLISHED";

    case "archive":
      return (
        canPublishContent.value &&
        ["DRAFT", "REVIEW", "PUBLISHED"].includes(item.status)
      );

    case "restore":
      return canPublishContent.value && item.status === "ARCHIVED";
  }
}

function getVisiblePages(): number[] {
  const pages = new Set<number>();

  pages.add(1);
  pages.add(totalPages.value);

  for (
    let current = Math.max(1, page.value - 2);
    current <= Math.min(totalPages.value, page.value + 2);
    current++
  ) {
    pages.add(current);
  }

  return [...pages].filter((value) => value > 0).sort((a, b) => a - b);
}

function goToPage(nextPage: number) {
  if (nextPage < 1 || nextPage > totalPages.value || nextPage === page.value) {
    return;
  }

  page.value = nextPage;
  void loadContent();
}

/**
 * Возврат из предпросмотра с query-параметром ?edit=id
 * открывает форму редактирования нужного материала.
 */
watch(
  () => route.query.edit,
  async (contentId) => {
    if (
      typeof contentId !== "string" ||
      !contentId ||
      !canUpdateContent.value
    ) {
      return;
    }

    openEditForm(contentId);

    await router.replace({
      name: "content",
      query: {},
    });
  },
  { immediate: true },
);

watch([search, selectedType, selectedStatus, selectedCategoryId], () => {
  if (searchTimeout) clearTimeout(searchTimeout);

  searchTimeout = setTimeout(() => {
    page.value = 1;
    void loadContent();
  }, 350);
});

onMounted(() => {
  void loadContent();
});

onUnmounted(() => {
  if (searchTimeout) clearTimeout(searchTimeout);
  if (successTimeout) clearTimeout(successTimeout);
});
</script>

<template>
  <section class="content-page">
    <header class="content-page__header">
      <div>
        <span class="content-page__eyebrow">УПРАВЛЕНИЕ КОНТЕНТОМ</span>
        <h1>Материалы</h1>
        <p>Управление статьями и новостями сайта</p>
      </div>

      <button
        v-if="canCreateContent"
        type="button"
        class="content-button content-button--primary"
        @click="openCreateForm"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Создать материал
      </button>
    </header>

    <Transition name="content-message">
      <div v-if="successMessage" class="content-alert content-alert--success">
        <span>{{ successMessage }}</span>
        <button type="button" aria-label="Закрыть" @click="successMessage = ''">
          ×
        </button>
      </div>
    </Transition>

    <Transition name="content-message">
      <div v-if="errorMessage" class="content-alert content-alert--error">
        <span>{{ errorMessage }}</span>
        <button type="button" aria-label="Закрыть" @click="errorMessage = ''">
          ×
        </button>
      </div>
    </Transition>

    <div v-if="selectedCategoryId" class="content-category-filter">
      <div>
        <span class="content-category-filter__label">Материалы категории</span>
        <strong>{{ selectedCategoryName || "Выбранная категория" }}</strong>
      </div>
      <button type="button" @click="clearCategoryFilter">
        Сбросить категорию
      </button>
    </div>

    <div class="content-toolbar">
      <label class="content-search">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4 4" />
        </svg>

        <input
          v-model="search"
          type="search"
          placeholder="Поиск по названию или slug..."
          aria-label="Поиск материалов"
        />
      </label>

      <select
        v-model="selectedType"
        class="content-filter"
        aria-label="Фильтр по типу"
      >
        <option value="">Все типы</option>
        <option value="ARTICLE">Статьи</option>
        <option value="NEWS">Новости</option>
      </select>

      <select
        v-model="selectedStatus"
        class="content-filter"
        aria-label="Фильтр по статусу"
      >
        <option value="">Все статусы</option>
        <option value="DRAFT">Черновики</option>
        <option value="REVIEW">На проверке</option>
        <option value="SCHEDULED">Запланированные</option>
        <option value="PUBLISHED">Опубликованные</option>
        <option value="ARCHIVED">Архив</option>
      </select>

      <button
        v-if="hasActiveFilters"
        type="button"
        class="content-button content-button--secondary content-reset"
        @click="resetFilters"
      >
        Сбросить
      </button>
    </div>

    <div class="content-table-card">
      <div class="content-table-card__header">
        <div>
          <h2>Список материалов</h2>
          <span v-if="loading" class="content-loading-label">
            Обновление...
          </span>
        </div>

        <span class="content-total">Всего: {{ total }}</span>
      </div>

      <div class="content-table-wrapper">
        <table class="content-table">
          <thead>
            <tr>
              <th class="content-column-material">Материал</th>
              <th>Тип</th>
              <th class="content-column-category">Категория</th>
              <th class="content-column-author">Автор</th>
              <th>Статус</th>
              <th>Обновлён</th>
              <th class="content-column-actions">Действия</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="loading && items.length === 0">
              <td colspan="7" class="content-table__message">
                <span class="content-spinner" />
                Загрузка материалов...
              </td>
            </tr>

            <tr v-else-if="items.length === 0">
              <td colspan="7" class="content-table__message">
                {{
                  hasActiveFilters
                    ? "По заданным условиям материалы не найдены."
                    : "Материалов пока нет."
                }}
              </td>
            </tr>

            <tr v-for="item in items" v-else :key="item.id">
              <td class="content-column-material">
                <div class="content-title-cell">
                  <strong :title="item.title">{{ item.title }}</strong>
                  <span :title="item.slug">{{ item.slug }}</span>
                </div>
              </td>

              <td>
                <span class="content-type">
                  {{ typeLabels[item.type] }}
                </span>
              </td>

              <td class="content-muted content-column-category">
                {{ item.category?.name || "—" }}
              </td>

              <td class="content-muted content-column-author">
                {{ item.author?.displayName || "—" }}
              </td>

              <td>
                <span
                  class="content-status"
                  :class="getStatusClass(item.status)"
                >
                  {{ statusLabels[item.status] }}
                </span>
              </td>

              <td class="content-date">
                {{ formatDate(item.updatedAt) }}
              </td>

              <td class="content-column-actions">
                <div class="content-actions">
                  <button
                    v-if="canReadContent"
                    type="button"
                    class="content-icon-button"
                    title="Просмотреть"
                    aria-label="Просмотреть"
                    @click="openPreview(item.id)"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"
                      />
                      <circle cx="12" cy="12" r="2.5" />
                    </svg>
                  </button>

                  <button
                    v-if="canUpdateContent"
                    type="button"
                    class="content-icon-button"
                    title="Редактировать"
                    aria-label="Редактировать"
                    @click="openEditForm(item.id)"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"
                      />
                    </svg>
                  </button>

                  <button
                    v-if="canRunAction(item, 'submit-review')"
                    type="button"
                    class="content-icon-button"
                    title="Отправить на проверку"
                    aria-label="Отправить на проверку"
                    @click="runLifecycleAction(item, 'submit-review')"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 12h15M13 5l7 7-7 7" />
                    </svg>
                  </button>

                  <button
                    v-if="canRunAction(item, 'return-to-draft')"
                    type="button"
                    class="content-icon-button"
                    title="Вернуть в черновики"
                    aria-label="Вернуть в черновики"
                    @click="runLifecycleAction(item, 'return-to-draft')"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M20 12H5m7 7-7-7 7-7" />
                    </svg>
                  </button>

                  <button
                    v-if="canRunAction(item, 'publish')"
                    type="button"
                    class="content-icon-button content-icon-button--primary"
                    title="Опубликовать"
                    aria-label="Опубликовать"
                    @click="runLifecycleAction(item, 'publish')"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 16V4m-5 5 5-5 5 5M5 14v5h14v-5" />
                    </svg>
                  </button>

                  <button
                    v-if="canRunAction(item, 'unpublish')"
                    type="button"
                    class="content-icon-button"
                    title="Снять с публикации"
                    aria-label="Снять с публикации"
                    @click="runLifecycleAction(item, 'unpublish')"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 4v12m-5-5 5 5 5-5M5 19h14" />
                    </svg>
                  </button>

                  <button
                    v-if="canRunAction(item, 'archive')"
                    type="button"
                    class="content-icon-button content-icon-button--danger"
                    title="Переместить в архив"
                    aria-label="Переместить в архив"
                    @click="runLifecycleAction(item, 'archive')"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 7h16v13H4zM3 4h18v3H3zM9 11h6" />
                    </svg>
                  </button>

                  <button
                    v-if="canRunAction(item, 'restore')"
                    type="button"
                    class="content-icon-button"
                    title="Восстановить из архива"
                    aria-label="Восстановить из архива"
                    @click="runLifecycleAction(item, 'restore')"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" />
                      <path d="M3 3v5h5M12 8v4l3 2" />
                    </svg>
                  </button>

                  <button
                    v-if="canDeleteContent"
                    type="button"
                    class="content-icon-button content-icon-button--danger"
                    title="Удалить материал"
                    aria-label="Удалить материал"
                    @click="requestDelete(item)"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3"
                      />
                    </svg>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="content-mobile-list">
        <div v-if="loading && items.length === 0" class="content-mobile-state">
          <span class="content-spinner" />
          Загрузка материалов...
        </div>

        <div v-else-if="items.length === 0" class="content-mobile-state">
          {{
            hasActiveFilters
              ? "По заданным условиям материалы не найдены."
              : "Материалов пока нет."
          }}
        </div>

        <article
          v-for="item in items"
          v-else
          :key="item.id"
          class="content-mobile-card"
        >
          <div class="content-mobile-card__heading">
            <div class="content-mobile-card__title">
              <span class="content-type">
                {{ typeLabels[item.type] }}
              </span>
              <h3>{{ item.title }}</h3>
              <span class="content-mobile-card__slug">{{ item.slug }}</span>
            </div>

            <span class="content-status" :class="getStatusClass(item.status)">
              {{ statusLabels[item.status] }}
            </span>
          </div>

          <dl class="content-mobile-card__details">
            <div>
              <dt>Категория</dt>
              <dd>{{ item.category?.name || "—" }}</dd>
            </div>

            <div>
              <dt>Автор</dt>
              <dd>{{ item.author?.displayName || "—" }}</dd>
            </div>

            <div>
              <dt>Обновлён</dt>
              <dd>{{ formatDate(item.updatedAt) }}</dd>
            </div>
          </dl>

          <div
            v-if="
              canReadContent ||
              canUpdateContent ||
              canDeleteContent ||
              canRunAction(item, 'submit-review') ||
              canRunAction(item, 'return-to-draft') ||
              canRunAction(item, 'publish') ||
              canRunAction(item, 'unpublish') ||
              canRunAction(item, 'archive') ||
              canRunAction(item, 'restore')
            "
            class="content-mobile-card__actions"
          >
            <button
              v-if="canReadContent"
              type="button"
              class="content-icon-button"
              title="Просмотреть"
              aria-label="Просмотреть"
              @click="openPreview(item.id)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"
                />
                <circle cx="12" cy="12" r="2.5" />
              </svg>
            </button>

            <button
              v-if="canUpdateContent"
              type="button"
              class="content-icon-button"
              title="Редактировать"
              aria-label="Редактировать"
              @click="openEditForm(item.id)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"
                />
              </svg>
            </button>

            <button
              v-if="canRunAction(item, 'submit-review')"
              type="button"
              class="content-icon-button"
              title="Отправить на проверку"
              aria-label="Отправить на проверку"
              @click="runLifecycleAction(item, 'submit-review')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12h15M13 5l7 7-7 7" />
              </svg>
            </button>

            <button
              v-if="canRunAction(item, 'return-to-draft')"
              type="button"
              class="content-icon-button"
              title="Вернуть в черновики"
              aria-label="Вернуть в черновики"
              @click="runLifecycleAction(item, 'return-to-draft')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 12H5m7 7-7-7 7-7" />
              </svg>
            </button>

            <button
              v-if="canRunAction(item, 'publish')"
              type="button"
              class="content-icon-button content-icon-button--primary"
              title="Опубликовать"
              aria-label="Опубликовать"
              @click="runLifecycleAction(item, 'publish')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 16V4m-5 5 5-5 5 5M5 14v5h14v-5" />
              </svg>
            </button>

            <button
              v-if="canRunAction(item, 'unpublish')"
              type="button"
              class="content-icon-button"
              title="Снять с публикации"
              aria-label="Снять с публикации"
              @click="runLifecycleAction(item, 'unpublish')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v12m-5-5 5 5 5-5M5 19h14" />
              </svg>
            </button>

            <button
              v-if="canRunAction(item, 'archive')"
              type="button"
              class="content-icon-button content-icon-button--danger"
              title="Переместить в архив"
              aria-label="Переместить в архив"
              @click="runLifecycleAction(item, 'archive')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16v13H4zM3 4h18v3H3zM9 11h6" />
              </svg>
            </button>

            <button
              v-if="canRunAction(item, 'restore')"
              type="button"
              class="content-icon-button"
              title="Восстановить из архива"
              aria-label="Восстановить из архива"
              @click="runLifecycleAction(item, 'restore')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" />
                <path d="M3 3v5h5M12 8v4l3 2" />
              </svg>
            </button>

            <button
              v-if="canDeleteContent"
              type="button"
              class="content-icon-button content-icon-button--danger"
              title="Удалить материал"
              aria-label="Удалить материал"
              @click="requestDelete(item)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" />
              </svg>
            </button>
          </div>
        </article>
      </div>

      <footer v-if="totalPages > 1" class="content-pagination">
        <span>Страница {{ page }} из {{ totalPages }}</span>

        <div class="content-pagination__controls">
          <button
            type="button"
            :disabled="page <= 1"
            aria-label="Предыдущая страница"
            @click="goToPage(page - 1)"
          >
            Назад
          </button>

          <template
            v-for="(pageNumber, index) in getVisiblePages()"
            :key="pageNumber"
          >
            <span
              v-if="index > 0 && pageNumber - getVisiblePages()[index - 1] > 1"
              class="content-pagination__dots"
            >
              …
            </span>

            <button
              type="button"
              :class="{ 'is-active': pageNumber === page }"
              :aria-current="pageNumber === page ? 'page' : undefined"
              @click="goToPage(pageNumber)"
            >
              {{ pageNumber }}
            </button>
          </template>

          <button
            type="button"
            :disabled="page >= totalPages"
            aria-label="Следующая страница"
            @click="goToPage(page + 1)"
          >
            Далее
          </button>
        </div>
      </footer>
    </div>

    <ContentFormModal
      v-model="showForm"
      :content-id="editingContentId"
      @saved="handleFormSaved"
    />

    <ContentActionConfirmModal
      v-model="actionConfirmOpen"
      :title="actionConfirmConfig.title"
      :description="actionConfirmConfig.description"
      :item-title="pendingAction?.item.title ?? ''"
      :confirm-label="actionConfirmConfig.confirmLabel"
      :variant="actionConfirmConfig.variant"
      :loading="actionConfirmLoading"
      @update:model-value="(value) => !value && closeActionConfirm()"
      @confirm="confirmLifecycleAction"
    />
    <ContentActionConfirmModal
      v-model="deleteConfirmOpen"
      title="Удалить материал?"
      description="Материал будет перемещён в удалённые. Он перестанет отображаться в списке материалов. Это действие можно будет восстановить только при наличии соответствующего механизма восстановления."
      :item-title="pendingDeleteItem?.title ?? ''"
      confirm-label="Удалить материал"
      variant="danger"
      :loading="deleteConfirmLoading"
      @update:model-value="(value) => !value && closeDeleteConfirm()"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped>
.content-category-filter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 15px;
  border: 1px solid #dfe4f1;
  border-radius: 9px;
  background: #f7f8fc;
}

.content-category-filter > div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4px;
}

.content-category-filter__label {
  color: #858b99;
  font-size: 10px;
}

.content-category-filter strong {
  overflow-wrap: anywhere;
  color: #34394a;
  font-size: 12px;
}

.content-category-filter button {
  flex: 0 0 auto;
  padding: 5px 0;
  border: 0;
  background: transparent;
  color: #626d9f;
  cursor: pointer;
  font: inherit;
  font-size: 10px;
}

@media (max-width: 600px) {
  .content-category-filter {
    align-items: flex-start;
    flex-direction: column;
  }
}

.content-table-card,
.content-mobile-list,
.content-mobile-card {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.content-mobile-card__heading,
.content-mobile-card__title {
  min-width: 0;
}

.content-mobile-card__title h3,
.content-mobile-card__slug,
.content-mobile-card__details dd {
  overflow-wrap: anywhere;
}

.content-page {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 20px;
}

.content-page__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.content-page__eyebrow {
  display: block;
  margin-bottom: 8px;
  color: #7882b3;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.2px;
}

.content-page__header h1 {
  margin: 0;
  color: #252a38;
  font-size: 23px;
  font-weight: 650;
  letter-spacing: -0.5px;
}

.content-page__header p {
  margin: 7px 0 0;
  color: #858b99;
  font-size: 12px;
}

.content-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: #fff;
}

.content-search {
  position: relative;
  display: flex;
  min-width: 180px;
  height: 39px;
  flex: 1;
  align-items: center;
}

.content-search svg {
  position: absolute;
  left: 12px;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: #969cab;
  stroke-width: 1.7;
  pointer-events: none;
}

.content-search input,
.content-filter {
  width: 100%;
  height: 39px;
  border: 1px solid #e2e5ec;
  border-radius: 7px;
  outline: none;
  background: #fff;
  color: #34384a;
  font: inherit;
  font-size: 12px;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}

.content-search input {
  padding: 0 12px 0 37px;
}

.content-search input::placeholder {
  color: #a4a9b5;
}

.content-search input:focus,
.content-filter:focus {
  border-color: #858fca;
  box-shadow: 0 0 0 3px rgb(112 123 169 / 12%);
}

.content-filter {
  width: 160px;
  flex: 0 0 160px;
  padding: 0 10px;
  cursor: pointer;
}

.content-button {
  display: inline-flex;
  min-height: 39px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: 7px;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  transition:
    background 0.15s,
    border-color 0.15s;
}

.content-button svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.content-button--primary {
  background: #30364a;
  color: #fff;
}

.content-button--primary:hover {
  background: #424b68;
}

.content-button--secondary {
  border-color: #e3e6ed;
  background: #fff;
  color: #626a7d;
}

.content-button--secondary:hover {
  background: #f7f8fa;
}

.content-reset {
  flex: 0 0 auto;
}

.content-alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid;
  border-radius: 8px;
  font-size: 12px;
}

.content-alert button {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 19px;
}

.content-alert--success {
  border-color: #cce8d7;
  background: #f1faf4;
  color: #287348;
}

.content-alert--error {
  border-color: #f0d1d1;
  background: #fff5f5;
  color: #a63e3e;
}

.content-table-card {
  min-width: 0;
  overflow: hidden;
  border: 1px solid #e9ebf0;
  border-radius: 11px;
  background: #fff;
}

.content-table-card__header {
  display: flex;
  min-height: 62px;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding: 14px 19px;
  border-bottom: 1px solid #edf0f4;
}

.content-table-card__header h2 {
  margin: 0;
  color: #303548;
  font-size: 13px;
  font-weight: 650;
}

.content-total,
.content-loading-label {
  color: #9298a6;
  font-size: 11px;
}

.content-loading-label {
  display: inline-block;
  margin-top: 4px;
  color: #707ba9;
}

.content-table-wrapper {
  width: 100%;
  overflow-x: auto;
}

.content-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.content-table th {
  padding: 12px 14px;
  border-bottom: 1px solid #edf0f4;
  background: #fafbfc;
  color: #858b99;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}

.content-table td {
  padding: 12px 14px;
  border-bottom: 1px solid #f0f1f4;
  color: #596074;
  font-size: 11px;
  vertical-align: middle;
}

.content-table tbody tr:last-child td {
  border-bottom: 0;
}

.content-table tbody tr {
  transition: background 0.15s;
}

.content-table tbody tr:hover {
  background: #fafbfe;
}

.content-column-material {
  width: 27%;
  min-width: 220px;
}

.content-column-actions {
  width: 175px;
  min-width: 175px;
}

.content-title-cell {
  display: flex;
  max-width: 340px;
  flex-direction: column;
  gap: 5px;
}

.content-title-cell strong,
.content-title-cell span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.content-title-cell strong {
  color: #34384a;
  font-size: 11px;
  font-weight: 650;
}

.content-title-cell span {
  color: #9a9eaa;
  font-size: 10px;
}

.content-type {
  color: #626b91;
  font-size: 11px;
}

.content-muted {
  color: #858b99 !important;
}

.content-date {
  color: #858b99 !important;
  white-space: nowrap;
}

.content-status {
  display: inline-flex;
  align-items: center;
  padding: 5px 8px;
  border-radius: 5px;
  font-size: 9px;
  font-weight: 600;
  white-space: nowrap;
}

.content-status--draft {
  background: #f0f1f4;
  color: #697080;
}

.content-status--review {
  background: #fff6e8;
  color: #a66d1d;
}

.content-status--scheduled {
  background: #f0edff;
  color: #7460b2;
}

.content-status--published {
  background: #eaf7ef;
  color: #328052;
}

.content-status--archived {
  background: #f1f1f1;
  color: #858585;
}

.content-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.content-icon-button {
  position: relative;
  display: inline-grid;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  place-items: center;
  border: 1px solid #e6e8ee;
  border-radius: 7px;
  background: #fff;
  color: #697186;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;
}

.content-icon-button:hover {
  border-color: #cbd1e7;
  background: #f3f5fb;
  color: #4e5d9a;
}

.content-icon-button svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.content-icon-button--primary {
  border-color: #dce5df;
  background: #f2f8f4;
  color: #3d8358;
}

.content-icon-button--primary:hover {
  border-color: #b7d9c2;
  background: #e6f4ea;
  color: #286d42;
}

.content-icon-button--danger {
  border-color: #eee0e0;
  background: #fff;
  color: #a56a6a;
}

.content-icon-button--danger:hover {
  border-color: #e8caca;
  background: #fff3f3;
  color: #a43e3e;
}

.content-icon-button:focus-visible,
.content-button:focus-visible,
.content-pagination button:focus-visible {
  outline: 3px solid rgb(112 123 169 / 25%);
  outline-offset: 2px;
}

.content-table__message {
  height: 145px;
  color: #9298a6 !important;
  text-align: center;
}

.content-spinner {
  display: inline-block;
  width: 16px;
  height: 16px;
  margin-right: 8px;
  border: 2px solid #e3e6ed;
  border-top-color: #707ba9;
  border-radius: 50%;
  vertical-align: middle;
  animation: content-spin 0.7s linear infinite;
}

.content-pagination {
  display: flex;
  min-height: 60px;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding: 12px 18px;
  border-top: 1px solid #edf0f4;
  color: #858b99;
  font-size: 11px;
}

.content-pagination__controls {
  display: flex;
  align-items: center;
  gap: 5px;
}

.content-pagination button {
  min-width: 31px;
  height: 31px;
  padding: 0 9px;
  border: 1px solid #e5e7ed;
  border-radius: 6px;
  background: #fff;
  color: #596074;
  cursor: pointer;
  font: inherit;
  font-size: 10px;
}

.content-pagination button:hover:not(:disabled) {
  background: #f5f6fa;
}

.content-pagination button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.content-pagination button.is-active {
  border-color: #30364a;
  background: #30364a;
  color: #fff;
}

.content-pagination__dots {
  padding: 0 3px;
  color: #a1a5b0;
}

.content-message-enter-active,
.content-message-leave-active {
  transition:
    opacity 0.15s,
    transform 0.15s;
}

.content-message-enter-from,
.content-message-leave-to {
  transform: translateY(-4px);
  opacity: 0;
}

.content-mobile-list {
  display: none;
}

.content-mobile-card {
  margin-bottom: 12px;
  padding: 16px;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: #fff;
}

.content-mobile-card:last-child {
  margin-bottom: 0;
}

.content-mobile-card__heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.content-mobile-card__title {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 7px;
}

.content-mobile-card__title h3 {
  margin: 0;
  color: #34384a;
  font-size: 13px;
  font-weight: 650;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.content-mobile-card__slug {
  color: #969cab;
  font-size: 10px;
  overflow-wrap: anywhere;
}

.content-mobile-card__details {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 13px 10px;
  margin: 17px 0 0;
  padding-top: 14px;
  border-top: 1px solid #f0f1f4;
}

.content-mobile-card__details div {
  min-width: 0;
}

.content-mobile-card__details dt {
  margin-bottom: 5px;
  color: #969cab;
  font-size: 10px;
}

.content-mobile-card__details dd {
  margin: 0;
  color: #596074;
  font-size: 11px;
  overflow-wrap: anywhere;
}

.content-mobile-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 15px;
  padding-top: 13px;
  border-top: 1px solid #f0f1f4;
}

.content-mobile-state {
  display: flex;
  min-height: 120px;
  align-items: center;
  justify-content: center;
  padding: 20px;
  color: #9298a6;
  font-size: 12px;
  text-align: center;
}

@keyframes content-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (min-width: 601px) and (max-width: 1100px) {
  .content-column-category,
  .content-column-author {
    display: none;
  }

  .content-column-material {
    width: auto;
    min-width: 0;
  }

  .content-column-actions {
    width: 145px;
    min-width: 145px;
  }

  .content-table th,
  .content-table td {
    padding-right: 10px;
    padding-left: 10px;
  }

  .content-actions {
    flex-wrap: wrap;
  }
}

@media (max-width: 900px) {
  .content-toolbar {
    flex-wrap: wrap;
  }

  .content-search {
    flex-basis: 100%;
  }

  .content-filter {
    flex: 1;
  }
}

@media (max-width: 600px) {
  .content-page,
  .content-table-card {
    min-width: 0;
    max-width: 100%;
  }

  .content-mobile-list {
    width: 100%;
    padding: 12px;
    overflow: hidden;
  }

  .content-page__header {
    align-items: flex-start;
    flex-direction: column;
  }

  .content-page__header h1 {
    font-size: 20px;
  }

  .content-page__header > button {
    width: 100%;
  }

  .content-toolbar {
    padding: 11px;
  }

  .content-filter {
    min-width: 0;
    flex-basis: 100%;
  }

  .content-table-wrapper {
    display: none;
  }

  .content-mobile-list {
    display: block;
    padding: 12px;
    background: #f7f8fb;
  }

  .content-pagination {
    align-items: flex-start;
    flex-direction: column;
  }

  .content-pagination__controls {
    max-width: 100%;
    flex-wrap: wrap;
  }

  .content-table-card__header {
    padding: 13px 15px;
  }

  .content-mobile-card__heading {
    flex-direction: column;
  }
}
</style>
