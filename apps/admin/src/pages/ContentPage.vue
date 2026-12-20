<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";

import { ApiRequestError } from "../services/api";
import { contentService } from "../services/content.service";
import { useAuthStore } from "../stores/auth.store";

import type {
  ContentItem,
  ContentLifecycleAction,
  ContentStatus,
  ContentType,
} from "../types/content";

const authStore = useAuthStore();

const items = ref<ContentItem[]>([]);
const loading = ref(false);
const actionLoadingId = ref<string | null>(null);
const errorMessage = ref("");
const successMessage = ref("");

const search = ref("");
const selectedType = ref<ContentType | "">("");
const selectedStatus = ref<ContentStatus | "">("");

const page = ref(1);
const limit = 20;
const total = ref(0);
const totalPages = ref(0);

let searchTimeout: ReturnType<typeof setTimeout> | undefined;

const hasFilters = computed(
  () =>
    Boolean(search.value.trim()) ||
    Boolean(selectedType.value) ||
    Boolean(selectedStatus.value),
);

const visibleRange = computed(() => {
  if (total.value === 0) {
    return "0";
  }

  const from = (page.value - 1) * limit + 1;
  const to = Math.min(page.value * limit, total.value);

  return `${from}–${to}`;
});

function getStatusLabel(status: ContentStatus): string {
  const labels: Record<ContentStatus, string> = {
    DRAFT: "Черновик",
    REVIEW: "На проверке",
    SCHEDULED: "Запланировано",
    PUBLISHED: "Опубликовано",
    ARCHIVED: "В архиве",
  };

  return labels[status];
}

function getTypeLabel(type: ContentType): string {
  return type === "ARTICLE" ? "Статья" : "Новость";
}

function getStatusClass(status: ContentStatus): string {
  return `content-status--${status.toLowerCase()}`;
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 409) {
      return "Материал уже изменён. Обновите список и повторите действие.";
    }

    if (error.status === 403) {
      return "Недостаточно прав для выполнения операции.";
    }

    if (error.status === 404) {
      return "Материал не найден. Возможно, он был удалён.";
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Произошла ошибка. Попробуйте ещё раз.";
}

async function loadContent(): Promise<void> {
  loading.value = true;
  errorMessage.value = "";

  try {
    const result = await contentService.getAll({
      page: page.value,
      limit,
      type: selectedType.value || undefined,
      status: selectedStatus.value || undefined,
      search: search.value.trim() || undefined,
    });

    items.value = result.items;
    total.value = result.pagination.total;
    totalPages.value = result.pagination.totalPages;
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

function resetFilters(): void {
  search.value = "";
  selectedType.value = "";
  selectedStatus.value = "";
  page.value = 1;
}

function changePage(nextPage: number): void {
  if (nextPage < 1 || nextPage > totalPages.value) {
    return;
  }

  page.value = nextPage;
}

function getAvailableActions(item: ContentItem): ContentLifecycleAction[] {
  const actions: ContentLifecycleAction[] = [];

  if (item.status === "DRAFT") {
    if (authStore.hasPermission("content.update")) {
      actions.push("submit-review");
    }

    if (authStore.hasPermission("content.publish")) {
      actions.push("publish", "archive");
    }
  }

  if (item.status === "REVIEW") {
    if (authStore.hasPermission("content.update")) {
      actions.push("return-to-draft");
    }

    if (authStore.hasPermission("content.publish")) {
      actions.push("publish", "archive");
    }
  }

  if (item.status === "PUBLISHED") {
    if (authStore.hasPermission("content.publish")) {
      actions.push("unpublish", "archive");
    }
  }

  return actions;
}

function getActionLabel(action: ContentLifecycleAction): string {
  const labels: Record<ContentLifecycleAction, string> = {
    "submit-review": "На проверку",
    "return-to-draft": "В черновик",
    publish: "Опубликовать",
    unpublish: "Снять с публикации",
    archive: "В архив",
  };

  return labels[action];
}

async function executeAction(
  item: ContentItem,
  action: ContentLifecycleAction,
): Promise<void> {
  if (actionLoadingId.value) {
    return;
  }

  if (action === "archive") {
    const confirmed = window.confirm(
      `Переместить материал «${item.title}» в архив?`,
    );

    if (!confirmed) {
      return;
    }
  }

  actionLoadingId.value = item.id;
  errorMessage.value = "";
  successMessage.value = "";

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
    }

    successMessage.value = `Операция «${getActionLabel(action).toLowerCase()}» выполнена.`;

    await loadContent();
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    actionLoadingId.value = null;
  }
}

watch([selectedType, selectedStatus], () => {
  page.value = 1;
  void loadContent();
});

watch(search, () => {
  page.value = 1;

  if (searchTimeout) {
    clearTimeout(searchTimeout);
  }

  searchTimeout = setTimeout(() => {
    void loadContent();
  }, 350);
});

watch(page, () => {
  void loadContent();
});

onMounted(() => {
  void loadContent();
});
</script>

<template>
  <section class="content-page">
    <div class="content-page__heading">
      <div>
        <h1>Управление контентом</h1>
        <p>Создание, публикация и управление материалами сайта.</p>
      </div>

      <button
        class="content-button content-button--secondary"
        type="button"
        :disabled="loading"
        @click="loadContent"
      >
        <span aria-hidden="true">↻</span>
        Обновить
      </button>
    </div>

    <div class="content-toolbar">
      <div class="content-search">
        <span class="content-search__icon" aria-hidden="true">⌕</span>
        <input
          v-model="search"
          type="search"
          placeholder="Поиск по названию или slug..."
          aria-label="Поиск материалов"
        />
      </div>

      <select
        v-model="selectedType"
        class="content-filter"
        aria-label="Тип материала"
      >
        <option value="">Все типы</option>
        <option value="ARTICLE">Статьи</option>
        <option value="NEWS">Новости</option>
      </select>

      <select
        v-model="selectedStatus"
        class="content-filter"
        aria-label="Статус материала"
      >
        <option value="">Все статусы</option>
        <option value="DRAFT">Черновики</option>
        <option value="REVIEW">На проверке</option>
        <option value="SCHEDULED">Запланированные</option>
        <option value="PUBLISHED">Опубликованные</option>
        <option value="ARCHIVED">Архив</option>
      </select>

      <button
        v-if="hasFilters"
        class="content-button content-button--text"
        type="button"
        @click="resetFilters"
      >
        Сбросить
      </button>
    </div>

    <div v-if="successMessage" class="content-alert content-alert--success">
      {{ successMessage }}
      <button
        type="button"
        aria-label="Закрыть уведомление"
        @click="successMessage = ''"
      >
        ×
      </button>
    </div>

    <div v-if="errorMessage" class="content-alert content-alert--error">
      {{ errorMessage }}
      <button
        type="button"
        aria-label="Закрыть уведомление"
        @click="errorMessage = ''"
      >
        ×
      </button>
    </div>

    <div class="content-table-card">
      <div class="content-table-card__header">
        <div>
          <h2>Материалы</h2>
          <span>Всего: {{ total }}</span>
        </div>

        <span v-if="loading" class="content-loading-label"> Загрузка... </span>
      </div>

      <div class="content-table-wrapper">
        <table class="content-table">
          <thead>
            <tr>
              <th>Материал</th>
              <th>Тип</th>
              <th>Категория</th>
              <th>Автор</th>
              <th>Статус</th>
              <th>Обновлён</th>
              <th>Действия</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="loading && items.length === 0">
              <td colspan="7" class="content-table__message">
                Загружаем материалы...
              </td>
            </tr>

            <tr v-else-if="items.length === 0">
              <td colspan="7" class="content-table__message">
                Материалы не найдены.
              </td>
            </tr>

            <tr v-for="item in items" v-else :key="item.id">
              <td>
                <div class="content-table__title">
                  <strong>{{ item.title }}</strong>
                  <span>{{ item.slug }}</span>
                </div>
              </td>

              <td>
                <span class="content-type">
                  {{ getTypeLabel(item.type) }}
                </span>
              </td>

              <td>{{ item.category?.name || "Без категории" }}</td>

              <td>{{ item.author.displayName || "—" }}</td>

              <td>
                <span
                  class="content-status"
                  :class="getStatusClass(item.status)"
                >
                  {{ getStatusLabel(item.status) }}
                </span>
              </td>

              <td class="content-table__date">
                {{ formatDate(item.updatedAt) }}
              </td>

              <td>
                <div
                  v-if="getAvailableActions(item).length"
                  class="content-actions"
                >
                  <button
                    v-for="action in getAvailableActions(item)"
                    :key="action"
                    type="button"
                    class="content-action"
                    :class="{
                      'content-action--primary': action === 'publish',
                      'content-action--danger': action === 'archive',
                    }"
                    :disabled="actionLoadingId !== null"
                    @click="executeAction(item, action)"
                  >
                    {{
                      actionLoadingId === item.id
                        ? "..."
                        : getActionLabel(action)
                    }}
                  </button>
                </div>

                <span v-else class="content-table__empty-action"> — </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="content-pagination">
        <span> Показано {{ visibleRange }} из {{ total }} </span>

        <div class="content-pagination__controls">
          <button
            type="button"
            :disabled="page <= 1 || loading"
            @click="changePage(page - 1)"
          >
            Назад
          </button>

          <span> {{ page }} / {{ Math.max(totalPages, 1) }} </span>

          <button
            type="button"
            :disabled="page >= totalPages || loading"
            @click="changePage(page + 1)"
          >
            Далее
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
