<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import ContentReadOnly from "../components/content/ContentReadOnly.vue";
import { ApiRequestError } from "../services/api";
import { contentService } from "../services/content.service";
import { useAuthStore } from "../stores/auth.store";

import type {
  ContentItem,
  ContentStatus,
  ContentType,
} from "../types/content";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const item = ref<ContentItem | null>(null);
const loading = ref(false);
const errorMessage = ref("");

const canReadContent = computed(() =>
  authStore.hasPermission("content.read"),
);

const canUpdateContent = computed(() =>
  authStore.hasPermission("content.update"),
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

const formattedDate = computed(() => {
  if (!item.value) return "—";

  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(item.value.updatedAt));
});

const formattedPublishedDate = computed(() => {
  if (!item.value?.publishedAt) return null;

  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(item.value.publishedAt));
});

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 403) {
      return "У вас нет разрешения на просмотр материалов.";
    }

    if (error.status === 404) {
      return "Материал не найден или был удалён.";
    }

    return error.message || "Не удалось загрузить материал.";
  }

  return error instanceof Error
    ? error.message
    : "Произошла непредвиденная ошибка.";
}

async function loadContent(): Promise<void> {
  item.value = null;
  errorMessage.value = "";

  if (!canReadContent.value) {
    errorMessage.value = "У вас нет разрешения на просмотр материалов.";
    return;
  }

  const id = String(route.params.id || "");

  if (!id) {
    errorMessage.value = "Не указан идентификатор материала.";
    return;
  }

  loading.value = true;

  try {
    item.value = await contentService.getOne(id);
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

function goBack(): void {
  void router.push({ name: "content" });
}

function editContent(): void {
  if (!item.value || !canUpdateContent.value) return;

  void router.push({
    name: "content",
    query: {
      edit: item.value.id,
    },
  });
}

onMounted(() => {
  void loadContent();
});

watch(
  () => route.params.id,
  () => {
    void loadContent();
  },
);
</script>

<template>
  <section class="content-preview">
    <header class="content-preview__toolbar">
      <button
        type="button"
        class="content-preview__back"
        @click="goBack"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 12H5m7 7-7-7 7-7" />
        </svg>
        К списку материалов
      </button>

      <button
        v-if="item && canUpdateContent"
        type="button"
        class="content-preview__edit"
        @click="editContent"
      >
        Редактировать
      </button>
    </header>

    <div v-if="loading" class="content-preview__state">
      <span class="content-preview__spinner" />
      Загрузка материала...
    </div>

    <div
      v-else-if="errorMessage"
      class="content-preview__state content-preview__state--error"
      role="alert"
    >
      <strong>Не удалось открыть материал</strong>
      <span>{{ errorMessage }}</span>
      <button type="button" @click="goBack">Вернуться к списку</button>
    </div>

    <article v-else-if="item" class="content-preview__article">
      <div class="content-preview__meta">
        <span class="content-preview__type">
          {{ typeLabels[item.type] }}
        </span>

        <span
          class="content-preview__status"
          :class="`content-preview__status--${item.status.toLowerCase()}`"
        >
          {{ statusLabels[item.status] }}
        </span>
      </div>

      <h1>{{ item.title }}</h1>

      <p class="content-preview__slug">
        /{{ item.slug }}
      </p>

      <p v-if="item.excerpt" class="content-preview__excerpt">
        {{ item.excerpt }}
      </p>

      <div class="content-preview__information">
        <div>
          <span>Автор</span>
          <strong>{{ item.author?.displayName || "—" }}</strong>
        </div>

        <div>
          <span>Категория</span>
          <strong>{{ item.category?.name || "—" }}</strong>
        </div>

        <div>
          <span>Обновлён</span>
          <strong>{{ formattedDate }}</strong>
        </div>

        <div v-if="item.readingTime">
          <span>Время чтения</span>
          <strong>{{ item.readingTime }} мин.</strong>
        </div>

        <div v-if="formattedPublishedDate">
          <span>Опубликован</span>
          <strong>{{ formattedPublishedDate }}</strong>
        </div>
      </div>

      <section
        v-if="item.type === 'ARTICLE' && item.articleDetails"
        class="content-preview__details"
      >
        <h2>Параметры статьи</h2>

        <div v-if="item.articleDetails.contentGoal">
          <span>Цель статьи</span>
          <p>{{ item.articleDetails.contentGoal }}</p>
        </div>

        <div v-if="item.articleDetails.targetAudience">
          <span>Целевая аудитория</span>
          <p>{{ item.articleDetails.targetAudience }}</p>
        </div>

        <div v-if="item.articleDetails.keyTakeaway">
          <span>Ключевой вывод</span>
          <p>{{ item.articleDetails.keyTakeaway }}</p>
        </div>
      </section>

      <section
        v-if="item.type === 'NEWS' && item.newsDetails"
        class="content-preview__details"
      >
        <h2>Параметры новости</h2>

        <div v-if="item.newsDetails.eventDate">
          <span>Дата события</span>
          <p>{{ item.newsDetails.eventDate }}</p>
        </div>

        <div v-if="item.newsDetails.sourceSummary">
          <span>Источник</span>
          <p>{{ item.newsDetails.sourceSummary }}</p>
        </div>

        <div v-if="item.newsDetails.practicalImpact">
          <span>Практическое значение</span>
          <p>{{ item.newsDetails.practicalImpact }}</p>
        </div>
      </section>

      <div class="content-preview__body">
        <h2>Содержимое публикации</h2>
        <ContentReadOnly :model-value="item.body" />
      </div>
    </article>
  </section>
</template>

<style scoped>
.content-preview {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 20px;
}

.content-preview__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.content-preview__back,
.content-preview__edit {
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 13px;
  border: 1px solid #e3e6ed;
  border-radius: 7px;
  background: #fff;
  color: #596074;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
}

.content-preview__back svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.content-preview__edit {
  border-color: #30364a;
  background: #30364a;
  color: #fff;
}

.content-preview__article {
  width: 100%;
  max-width: 920px;
  min-width: 0;
  margin: 0 auto;
  padding: 34px 40px;
  border: 1px solid #e9ebf0;
  border-radius: 11px;
  background: #fff;
}

.content-preview__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
}

.content-preview__type,
.content-preview__status {
  display: inline-flex;
  align-items: center;
  padding: 6px 9px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 650;
}

.content-preview__type {
  background: #f0f1f7;
  color: #626b91;
}

.content-preview__status--draft {
  background: #f0f1f4;
  color: #697080;
}

.content-preview__status--review {
  background: #fff6e8;
  color: #a66d1d;
}

.content-preview__status--scheduled {
  background: #f0edff;
  color: #7460b2;
}

.content-preview__status--published {
  background: #eaf7ef;
  color: #328052;
}

.content-preview__status--archived {
  background: #f1f1f1;
  color: #858585;
}

.content-preview__article h1 {
  margin: 0;
  color: #252a38;
  font-size: 32px;
  font-weight: 700;
  letter-spacing: -0.8px;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.content-preview__slug {
  margin: 12px 0 0;
  color: #999eaa;
  font-size: 11px;
  overflow-wrap: anywhere;
}

.content-preview__excerpt {
  margin: 22px 0 0;
  color: #656d80;
  font-size: 16px;
  line-height: 1.7;
}

.content-preview__information {
  display: flex;
  flex-wrap: wrap;
  gap: 20px 30px;
  margin-top: 26px;
  padding: 19px 0;
  border-top: 1px solid #edf0f4;
  border-bottom: 1px solid #edf0f4;
}

.content-preview__information div {
  display: flex;
  min-width: 110px;
  flex-direction: column;
  gap: 6px;
}

.content-preview__information span,
.content-preview__details span {
  color: #969cab;
  font-size: 10px;
}

.content-preview__information strong {
  color: #4c5366;
  font-size: 11px;
  font-weight: 600;
}

.content-preview__details {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 25px;
  padding: 18px;
  border: 1px solid #edf0f4;
  border-radius: 8px;
  background: #fafbfc;
}

.content-preview__details h2,
.content-preview__body h2 {
  margin: 0;
  color: #34384a;
  font-size: 16px;
  font-weight: 650;
}

.content-preview__details div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.content-preview__details p {
  margin: 0;
  color: #596074;
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.content-preview__body {
  margin-top: 32px;
}

.content-preview__body h2 {
  margin-bottom: 22px;
}

.content-preview__state {
  display: flex;
  min-height: 180px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 12px;
  padding: 24px;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: #fff;
  color: #858b99;
  font-size: 12px;
  text-align: center;
}

.content-preview__state--error strong {
  color: #a63e3e;
  font-size: 14px;
}

.content-preview__state button {
  min-height: 35px;
  padding: 0 12px;
  border: 1px solid #e3e6ed;
  border-radius: 6px;
  background: #fff;
  color: #596074;
  cursor: pointer;
}

.content-preview__spinner {
  width: 20px;
  height: 20px;
  border: 2px solid #e3e6ed;
  border-top-color: #707ba9;
  border-radius: 50%;
  animation: preview-spin 0.7s linear infinite;
}

@keyframes preview-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 600px) {
  .content-preview__article {
    padding: 22px 17px;
  }

  .content-preview__article h1 {
    font-size: 25px;
  }

  .content-preview__excerpt {
    font-size: 14px;
  }

  .content-preview__information {
    gap: 16px;
  }
}
</style>
