<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { ApiRequestError } from "../../services/api";
import { contentService } from "../../services/content.service";
import { categoriesService } from "../../services/categories.service";
import { useAuthStore } from "../../stores/auth.store";
import ContentEditor from "./ContentEditor.vue";
import { lockBodyScroll, unlockBodyScroll } from "../../utils/body-scroll-lock";

import type {
  ContentItem,
  ContentType,
  CreateContentPayload,
  UpdateContentPayload,
} from "../../types/content";

import type {
  Category,
  CategoryContentType,
  CreateCategoryPayload,
} from "../../types/category";

type TiptapDocument = Record<string, unknown>;

const EMPTY_TIPTAP_DOCUMENT: TiptapDocument = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

const props = defineProps<{
  modelValue: boolean;
  contentId?: string | null;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  saved: [];
}>();

const loading = ref(false);
const saving = ref(false);
const errorMessage = ref("");

const isEdit = computed(() => Boolean(props.contentId));

const authStore = useAuthStore();

const categories = ref<Category[]>([]);
const categoriesLoading = ref(false);
const categoryId = ref<string | null>(null);
const categoryError = ref("");

const canManageCategories = computed(() =>
  authStore.hasPermission("categories.manage"),
);

const showQuickCategoryForm = ref(false);
const quickCategoryName = ref("");
const quickCategorySlug = ref("");
const quickCategorySaving = ref(false);

const type = ref<ContentType>("ARTICLE");
const title = ref("");
const slug = ref("");
const excerpt = ref("");
const body = ref<TiptapDocument>(structuredClone(EMPTY_TIPTAP_DOCUMENT));
const bodyChanged = ref(false);

const contentGoal = ref("");
const targetAudience = ref("");
const keyTakeaway = ref("");

const eventDate = ref("");
const sourceSummary = ref("");
const practicalImpact = ref("");

const slugManuallyEdited = ref(false);

function generateSlug(value: string): string {
  const transliteration: Record<string, string> = {
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ё: "e",
    ж: "zh",
    з: "z",
    и: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "h",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "sch",
    ъ: "",
    ы: "y",
    ь: "",
    э: "e",
    ю: "yu",
    я: "ya",
  };

  return value
    .toLowerCase()
    .split("")
    .map((char) => transliteration[char] ?? char)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 255);
}

function isTiptapDocument(value: unknown): value is TiptapDocument {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const document = value as Record<string, unknown>;

  return document.type === "doc" && Array.isArray(document.content);
}

function cloneDocument(value: Record<string, unknown>): TiptapDocument {
  return JSON.parse(JSON.stringify(value)) as TiptapDocument;
}

function handleBodyUpdate(value: TiptapDocument): void {
  body.value = value;
  bodyChanged.value = true;
}

watch(title, (value) => {
  if (!slugManuallyEdited.value) {
    slug.value = generateSlug(value);
  }
});

function close(): void {
  if (saving.value || quickCategorySaving.value) return;

  emit("update:modelValue", false);
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    close();
  }
}

function resetForm(): void {
  type.value = "ARTICLE";
  title.value = "";
  slug.value = "";
  excerpt.value = "";

  body.value = structuredClone(EMPTY_TIPTAP_DOCUMENT);
  bodyChanged.value = false;

  contentGoal.value = "";
  targetAudience.value = "";
  keyTakeaway.value = "";

  eventDate.value = "";
  sourceSummary.value = "";
  practicalImpact.value = "";

  slugManuallyEdited.value = false;
  errorMessage.value = "";

  categoryId.value = null;
  categories.value = [];
  categoryError.value = "";

  showQuickCategoryForm.value = false;
  quickCategoryName.value = "";
  quickCategorySlug.value = "";
}

function fillForm(item: ContentItem): void {
  type.value = item.type;
  title.value = item.title;
  slug.value = item.slug;
  excerpt.value = item.excerpt ?? "";

  body.value = cloneDocument(item.body);
  bodyChanged.value = false;

  categoryId.value = item.categoryId;

  contentGoal.value = item.articleDetails?.contentGoal ?? "";
  targetAudience.value = item.articleDetails?.targetAudience ?? "";
  keyTakeaway.value = item.articleDetails?.keyTakeaway ?? "";

  eventDate.value = item.newsDetails?.eventDate
    ? item.newsDetails.eventDate.slice(0, 10)
    : "";

  sourceSummary.value = item.newsDetails?.sourceSummary ?? "";
  practicalImpact.value = item.newsDetails?.practicalImpact ?? "";

  slugManuallyEdited.value = true;
}

async function loadCategories(contentType: CategoryContentType): Promise<void> {
  categoriesLoading.value = true;
  categoryError.value = "";

  try {
    categories.value = await categoriesService.getAll(contentType);

    if (
      categoryId.value &&
      !categories.value.some((category) => category.id === categoryId.value)
    ) {
      categoryId.value = null;
    }
  } catch (error) {
    categories.value = [];

    categoryError.value =
      error instanceof Error
        ? error.message
        : "Не удалось загрузить категории.";
  } finally {
    categoriesLoading.value = false;
  }
}

function handleTypeChange(): void {
  categoryId.value = null;
  showQuickCategoryForm.value = false;

  void loadCategories(type.value);
}

function openQuickCategoryForm(): void {
  quickCategoryName.value = "";
  quickCategorySlug.value = "";
  categoryError.value = "";

  showQuickCategoryForm.value = true;
}

async function createQuickCategory(): Promise<void> {
  const name = quickCategoryName.value.trim();
  const slugValue = quickCategorySlug.value.trim();

  if (!name) {
    categoryError.value = "Введите название категории.";
    return;
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slugValue)) {
    categoryError.value =
      "Slug должен содержать латинские буквы, цифры и дефисы.";
    return;
  }

  quickCategorySaving.value = true;
  categoryError.value = "";

  try {
    const payload: CreateCategoryPayload = {
      name,
      slug: slugValue,
      contentType: type.value,
    };

    const created = await categoriesService.create(payload);

    await loadCategories(type.value);

    if (categories.value.some((category) => category.id === created.id)) {
      categoryId.value = created.id;
    }

    showQuickCategoryForm.value = false;
    quickCategoryName.value = "";
    quickCategorySlug.value = "";
  } catch (error) {
    categoryError.value =
      error instanceof Error ? error.message : "Не удалось создать категорию.";
  } finally {
    quickCategorySaving.value = false;
  }
}

async function loadContent(): Promise<void> {
  if (!props.contentId) {
    resetForm();
    await loadCategories(type.value);
    return;
  }

  loading.value = true;
  errorMessage.value = "";

  try {
    const item = await contentService.getOne(props.contentId);

    fillForm(item);

    await loadCategories(item.type);

    // Сохраняем исходную категорию после загрузки списка.
    categoryId.value = item.categoryId;
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : "Не удалось загрузить материал.";
  } finally {
    loading.value = false;
  }
}

function buildDetails(): Pick<
  CreateContentPayload,
  "articleDetails" | "newsDetails"
> {
  if (type.value === "ARTICLE") {
    return {
      articleDetails: {
        ...(contentGoal.value.trim() && {
          contentGoal: contentGoal.value.trim(),
        }),
        ...(targetAudience.value.trim() && {
          targetAudience: targetAudience.value.trim(),
        }),
        ...(keyTakeaway.value.trim() && {
          keyTakeaway: keyTakeaway.value.trim(),
        }),
      },
    };
  }

  return {
    newsDetails: {
      ...(eventDate.value && {
        eventDate: eventDate.value,
      }),
      ...(sourceSummary.value.trim() && {
        sourceSummary: sourceSummary.value.trim(),
      }),
      ...(practicalImpact.value.trim() && {
        practicalImpact: practicalImpact.value.trim(),
      }),
    },
  };
}

async function save(): Promise<void> {
  errorMessage.value = "";

  if (!title.value.trim()) {
    errorMessage.value = "Введите название материала.";
    return;
  }

  if (!slug.value.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.value)) {
    errorMessage.value =
      "Slug должен содержать латинские буквы, цифры и дефисы.";
    return;
  }

  if (!isEdit.value || bodyChanged.value) {
    if (!isTiptapDocument(body.value)) {
      errorMessage.value = "Содержимое должно быть документом Tiptap.";
      return;
    }
  }

  saving.value = true;

  try {
    const details = buildDetails();

    if (props.contentId) {
      const payload: UpdateContentPayload = {
        title: title.value.trim(),
        slug: slug.value.trim(),
        categoryId: categoryId.value,
        excerpt: excerpt.value.trim() || undefined,
        ...details,
        ...(bodyChanged.value && {
          body: body.value,
        }),
      };

      await contentService.update(props.contentId, payload);
    } else {
      const payload: CreateContentPayload = {
        type: type.value,
        title: title.value.trim(),
        slug: slug.value.trim(),
        categoryId: categoryId.value ?? undefined,
        excerpt: excerpt.value.trim() || undefined,
        body: body.value,
        ...details,
      };

      await contentService.create(payload);
    }

    emit("saved");
    emit("update:modelValue", false);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 409) {
      errorMessage.value = "Материал с таким slug уже существует.";
    } else if (error instanceof ApiRequestError && error.status === 403) {
      errorMessage.value = "Недостаточно прав для выполнения операции.";
    } else {
      errorMessage.value =
        error instanceof Error
          ? error.message
          : "Не удалось сохранить материал.";
    }
  } finally {
    saving.value = false;
  }
}

watch(
  () => [props.modelValue, props.contentId] as const,
  ([opened]) => {
    if (opened) {
      void loadContent();
    }
  },
);

let bodyScrollLocked = false;

function syncBodyScrollLock(opened: boolean): void {
  if (opened && !bodyScrollLocked) {
    lockBodyScroll();
    bodyScrollLocked = true;
  } else if (!opened && bodyScrollLocked) {
    unlockBodyScroll();
    bodyScrollLocked = false;
  }
}

watch(
  () => props.modelValue,
  (opened) => {
    syncBodyScrollLock(opened);

    if (opened) {
      window.addEventListener("keydown", handleKeydown);
    } else {
      window.removeEventListener("keydown", handleKeydown);
    }
  },
);

onMounted(() => {
  if (props.modelValue) {
    syncBodyScrollLock(true);

    window.addEventListener("keydown", handleKeydown);

    void loadContent();
  }
});

onUnmounted(() => {
  syncBodyScrollLock(false);

  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="content-modal">
      <div v-if="modelValue" class="content-modal-backdrop" @click.self="close">
        <section
          class="content-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="
            isEdit ? 'Редактирование материала' : 'Создание материала'
          "
        >
          <header class="content-modal__header">
            <div>
              <span class="content-modal__eyebrow"> УПРАВЛЕНИЕ КОНТЕНТОМ </span>

              <h2>
                {{ isEdit ? "Редактирование материала" : "Новый материал" }}
              </h2>

              <p>Заполните основные данные публикации.</p>
            </div>

            <button
              class="content-modal__close"
              type="button"
              aria-label="Закрыть"
              title="Закрыть"
              :disabled="saving"
              @click="close"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </header>

          <div v-if="loading" class="content-modal__loading">
            <span class="content-modal__spinner" />
            Загрузка материала...
          </div>

          <form v-else class="content-form" @submit.prevent="save">
            <div v-if="errorMessage" class="content-form__error" role="alert">
              <span>{{ errorMessage }}</span>
            </div>

            <section class="content-form__section">
              <div class="content-form__section-heading">
                <span class="content-form__section-number"> 01 </span>

                <div>
                  <h3>Основная информация</h3>
                  <p>Название, адрес и краткое описание публикации.</p>
                </div>
              </div>

              <div class="content-form__grid">
                <label
                  v-if="!isEdit"
                  class="content-form__field content-form__field--half"
                >
                  <span>Тип материала</span>

                  <select v-model="type" @change="handleTypeChange">
                    <option value="ARTICLE">Статья</option>
                    <option value="NEWS">Новость</option>
                  </select>
                </label>

                <label
                  class="content-form__field"
                  :class="{
                    'content-form__field--half': !isEdit,
                  }"
                >
                  <span>Название <b>*</b></span>

                  <input
                    v-model="title"
                    type="text"
                    maxlength="500"
                    placeholder="Введите название"
                    required
                  />
                </label>

                <label class="content-form__field">
                  <span>Slug <b>*</b></span>

                  <input
                    v-model="slug"
                    type="text"
                    maxlength="255"
                    placeholder="material-slug"
                    required
                    @input="slugManuallyEdited = true"
                  />

                  <small>
                    URL-адрес. Только латинские буквы, цифры и дефисы.
                  </small>
                </label>

                <label class="content-form__field">
                  <span>Краткое описание</span>

                  <textarea
                    v-model="excerpt"
                    rows="3"
                    placeholder="Краткий анонс материала"
                  />
                </label>

                <div class="content-form__field">
                  <label for="content-category">
                    <span>Категория</span>
                  </label>

                  <div class="content-form__select-wrap">
                    <select
                      id="content-category"
                      v-model="categoryId"
                      :disabled="categoriesLoading || saving"
                    >
                      <option :value="null">Без категории</option>

                      <option
                        v-for="category in categories"
                        :key="category.id"
                        :value="category.id"
                      >
                        {{ category.name }}
                      </option>
                    </select>

                    <span class="content-form__select-arrow" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </span>
                  </div>

                  <small v-if="categoriesLoading">
                    Загрузка категорий...
                  </small>

                  <small v-else-if="!categories.length && !categoryError">
                    Категории пока не созданы.
                  </small>

                  <small
                    v-if="categoryError"
                    class="content-form__category-error"
                    role="alert"
                  >
                    {{ categoryError }}
                  </small>

                  <button
                    v-if="canManageCategories"
                    class="content-form__category-create"
                    type="button"
                    :disabled="saving"
                    @click="openQuickCategoryForm"
                  >
                    + Создать категорию
                  </button>

                  <div
                    v-if="showQuickCategoryForm"
                    class="content-form__quick-category"
                  >
                    <label class="content-form__field">
                      <span>Название новой категории</span>

                      <input
                        v-model="quickCategoryName"
                        type="text"
                        maxlength="150"
                        placeholder="Например, Разработка"
                        @input="
                          quickCategorySlug = generateSlug(quickCategoryName)
                        "
                      />
                    </label>

                    <label class="content-form__field">
                      <span>Slug</span>

                      <input
                        v-model="quickCategorySlug"
                        type="text"
                        maxlength="255"
                        placeholder="razrabotka"
                      />
                    </label>

                    <div class="content-form__quick-category-actions">
                      <button
                        type="button"
                        class="content-modal__button content-modal__button--secondary"
                        :disabled="quickCategorySaving"
                        @click="showQuickCategoryForm = false"
                      >
                        Отмена
                      </button>

                      <button
                        type="button"
                        class="content-modal__button content-modal__button--primary"
                        :disabled="
                          quickCategorySaving || !quickCategoryName.trim()
                        "
                        @click="createQuickCategory"
                      >
                        {{ quickCategorySaving ? "Создание..." : "Создать" }}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section class="content-form__section">
              <div class="content-form__section-heading">
                <span class="content-form__section-number"> 02 </span>

                <div>
                  <h3>Содержимое</h3>

                  <p>
                    Визуальный редактор публикаций. Используйте форматирование,
                    заголовки и списки для структурирования материала.
                  </p>
                </div>
              </div>

              <ContentEditor
                :model-value="body"
                :disabled="saving || (isEdit && !isTiptapDocument(body))"
                @update:model-value="handleBodyUpdate"
              />

              <p
                v-if="isEdit && !isTiptapDocument(body)"
                class="content-form__legacy-warning"
                role="status"
              >
                У этого материала старый или неподдерживаемый формат
                содержимого. Текст не будет изменён при сохранении остальных
                полей.
              </p>
            </section>

            <section class="content-form__section">
              <div class="content-form__section-heading">
                <span class="content-form__section-number"> 03 </span>

                <div>
                  <h3>
                    {{
                      type === "ARTICLE"
                        ? "Параметры статьи"
                        : "Параметры новости"
                    }}
                  </h3>

                  <p>Дополнительная информация для редакционной работы.</p>
                </div>
              </div>

              <div v-if="type === 'ARTICLE'" class="content-form__grid">
                <label class="content-form__field">
                  <span>Цель статьи</span>

                  <input
                    v-model="contentGoal"
                    type="text"
                    placeholder="Например, объяснить технологию"
                  />
                </label>

                <label class="content-form__field">
                  <span>Целевая аудитория</span>

                  <textarea
                    v-model="targetAudience"
                    rows="2"
                    placeholder="Для кого предназначена статья"
                  />
                </label>

                <label class="content-form__field">
                  <span>Ключевой вывод</span>

                  <textarea
                    v-model="keyTakeaway"
                    rows="2"
                    placeholder="Главная мысль материала"
                  />
                </label>
              </div>

              <div v-else class="content-form__grid">
                <label class="content-form__field">
                  <span>Дата события</span>

                  <input v-model="eventDate" type="date" />
                </label>

                <label class="content-form__field">
                  <span>Источник / сводка</span>

                  <textarea
                    v-model="sourceSummary"
                    rows="2"
                    placeholder="Источник и краткое описание события"
                  />
                </label>

                <label class="content-form__field">
                  <span>Практическое влияние</span>

                  <textarea
                    v-model="practicalImpact"
                    rows="2"
                    placeholder="Почему эта новость важна"
                  />
                </label>
              </div>
            </section>

            <footer class="content-modal__footer">
              <button
                class="content-modal__button content-modal__button--secondary"
                type="button"
                :disabled="saving"
                @click="close"
              >
                Отмена
              </button>

              <button
                class="content-modal__button content-modal__button--primary"
                type="submit"
                :disabled="saving"
              >
                <span v-if="saving" class="content-modal__button-spinner" />

                {{
                  saving
                    ? "Сохранение..."
                    : isEdit
                      ? "Сохранить изменения"
                      : "Сохранить черновик"
                }}
              </button>
            </footer>
          </form>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.content-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px;
  overflow-y: auto;
  background: rgb(20 24 36 / 55%);
  backdrop-filter: blur(3px);
}

.content-modal {
  display: flex;
  width: min(760px, 100%);
  max-height: min(900px, calc(100vh - 56px));
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #e8eaf0;
  border-radius: 15px;
  background: #fff;
  box-shadow: 0 24px 80px rgb(15 20 35 / 22%);
}

.content-modal__header {
  display: flex;
  flex: 0 0 auto;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding: 25px 28px 22px;
  border-bottom: 1px solid #edf0f4;
}

.content-modal__eyebrow {
  display: block;
  margin-bottom: 9px;
  color: #7882b3;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.2px;
}

.content-modal__header h2 {
  margin: 0;
  color: #252a38;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.5px;
}

.content-modal__header p {
  margin: 7px 0 0;
  color: #858b99;
  font-size: 12px;
  line-height: 1.5;
}

.content-modal__close {
  display: grid;
  width: 35px;
  height: 35px;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid #e9ebf0;
  border-radius: 8px;
  background: #fff;
  color: #777e8d;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}

.content-modal__close:hover {
  background: #f3f4f8;
  color: #252a38;
}

.content-modal__close:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.content-modal__close svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}

.content-form {
  min-height: 0;
  overflow-y: auto;
  padding: 24px 28px 0;
}

.content-form__section {
  margin-bottom: 27px;
}

.content-form__section + .content-form__section {
  padding-top: 23px;
  border-top: 1px solid #edf0f4;
}

.content-form__section-heading {
  display: flex;
  align-items: flex-start;
  gap: 13px;
  margin-bottom: 19px;
}

.content-form__section-number {
  display: grid;
  width: 29px;
  height: 29px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 8px;
  background: #f0f1fa;
  color: #707ba9;
  font-size: 10px;
  font-weight: 700;
}

.content-form__section-heading h3 {
  margin: 1px 0 5px;
  color: #303548;
  font-size: 13px;
  font-weight: 650;
}

.content-form__section-heading p {
  margin: 0;
  color: #9298a6;
  font-size: 11px;
  line-height: 1.5;
}

.content-form__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 17px 18px;
}

.content-form__field {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 7px;
}

.content-form__field--half {
  grid-column: span 1;
}

.content-form__field > span,
.content-form__field > label > span {
  color: #555c6d;
  font-size: 11px;
  font-weight: 600;
}

.content-form__field > span b {
  color: #c65e5e;
}

.content-form__field input,
.content-form__field select,
.content-form__field textarea {
  width: 100%;
  min-width: 0;
  border: 1px solid #e1e4eb;
  border-radius: 7px;
  outline: none;
  background: #fff;
  color: #303548;
  font: inherit;
  font-size: 12px;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}

.content-form__field input,
.content-form__field select {
  height: 40px;
  padding: 0 12px;
}

.content-form__field textarea {
  min-height: 76px;
  padding: 10px 12px;
  line-height: 1.5;
  resize: vertical;
}

.content-form__field input::placeholder,
.content-form__field textarea::placeholder {
  color: #b0b4bf;
}

.content-form__field input:focus,
.content-form__field select:focus,
.content-form__field textarea:focus {
  border-color: #8993c4;
  box-shadow: 0 0 0 3px rgb(116 125 169 / 12%);
}

.content-form__field small {
  color: #999eaa;
  font-size: 10px;
  line-height: 1.5;
}

.content-form__json {
  min-height: 180px !important;
  border-color: #dfe3ed !important;
  background: #f8f9fc !important;
  color: #414960 !important;
  font-family: Consolas, "Courier New", monospace !important;
  font-size: 12px !important;
  line-height: 1.65 !important;
  tab-size: 2;
}

.content-form__error {
  margin-bottom: 20px;
  padding: 11px 13px;
  border: 1px solid #f0d1d1;
  border-radius: 7px;
  background: #fff5f5;
  color: #a63e3e;
  font-size: 12px;
  line-height: 1.5;
}

.content-form__legacy-warning {
  margin: 12px 0 0;
  padding: 11px 13px;
  border: 1px solid #ead9b5;
  border-radius: 7px;
  background: #fffaf0;
  color: #80652f;
  font-size: 11px;
  line-height: 1.5;
}

/* Category select */

.content-form__select-wrap {
  position: relative;
}

.content-form__select-wrap select {
  width: 100%;
  height: 40px;
  padding: 0 38px 0 12px;
  appearance: none;
  border: 1px solid #dfe2ea;
  border-radius: 8px;
  outline: none;
  background: #fff;
  color: #303548;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.content-form__select-wrap select:focus {
  border-color: #8993c4;
  box-shadow: 0 0 0 3px rgb(116 125 169 / 12%);
}

.content-form__select-wrap select:disabled {
  background: #f5f6f8;
  color: #999eaa;
  cursor: not-allowed;
}

.content-form__select-arrow {
  position: absolute;
  top: 50%;
  right: 12px;
  display: flex;
  width: 16px;
  height: 16px;
  align-items: center;
  justify-content: center;
  color: #737b91;
  pointer-events: none;
  transform: translateY(-50%);
}

.content-form__select-arrow svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.content-form__category-error {
  color: #a63e3e !important;
}

.content-form__category-create {
  align-self: flex-start;
  width: fit-content;
  margin-top: 5px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #626d9f;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
}

.content-form__category-create:hover {
  color: #414b7b;
  text-decoration: underline;
}

.content-form__category-create:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Quick category creation */

.content-form__quick-category {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
  padding: 15px;
  border: 1px solid #e1e4eb;
  border-radius: 8px;
  background: #f8f9fc;
}

.content-form__quick-category-actions {
  display: flex;
  grid-column: 1 / -1;
  justify-content: flex-end;
  gap: 8px;
}

.content-modal__footer {
  position: sticky;
  bottom: 0;
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin: 0 -28px;
  padding: 16px 28px;
  border-top: 1px solid #edf0f4;
  background: rgb(255 255 255 / 97%);
}

.content-modal__button {
  display: inline-flex;
  min-height: 39px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 15px;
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

.content-modal__button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.content-modal__button--secondary {
  border-color: #e3e6ed;
  background: #fff;
  color: #626a7d;
}

.content-modal__button--secondary:hover:not(:disabled) {
  background: #f7f8fa;
}

.content-modal__button--primary {
  background: #30364a;
  color: #fff;
}

.content-modal__button--primary:hover:not(:disabled) {
  background: #424b68;
}

.content-modal__loading {
  display: flex;
  min-height: 220px;
  align-items: center;
  justify-content: center;
  gap: 11px;
  color: #858b99;
  font-size: 12px;
}

.content-modal__spinner,
.content-modal__button-spinner {
  width: 17px;
  height: 17px;
  border: 2px solid #e3e6ed;
  border-top-color: #707ba9;
  border-radius: 50%;
  animation: content-spin 0.7s linear infinite;
}

.content-modal__button-spinner {
  width: 13px;
  height: 13px;
  border-color: rgb(255 255 255 / 35%);
  border-top-color: #fff;
}

@keyframes content-spin {
  to {
    transform: rotate(360deg);
  }
}

.content-modal-enter-active,
.content-modal-leave-active {
  transition: opacity 0.18s ease;
}

.content-modal-enter-active .content-modal,
.content-modal-leave-active .content-modal {
  transition: transform 0.18s ease;
}

.content-modal-enter-from,
.content-modal-leave-to {
  opacity: 0;
}

.content-modal-enter-from .content-modal,
.content-modal-leave-to .content-modal {
  transform: translateY(10px) scale(0.99);
}

@media (max-width: 640px) {
  .content-modal-backdrop {
    align-items: flex-end;
    padding: 0;
  }

  .content-modal {
    width: 100%;
    max-height: 94vh;
    border-radius: 15px 15px 0 0;
  }

  .content-modal__header {
    padding: 20px 19px 17px;
  }

  .content-form {
    padding: 20px 19px 0;
  }

  .content-form__grid {
    grid-template-columns: 1fr;
  }

  .content-form__field--half {
    grid-column: auto;
  }

  .content-form__quick-category {
    grid-template-columns: 1fr;
  }

  .content-form__quick-category-actions {
    grid-column: auto;
  }

  .content-modal__footer {
    margin: 0 -19px;
    padding: 14px 19px;
  }

  .content-modal__button {
    flex: 1;
  }
}
</style>
