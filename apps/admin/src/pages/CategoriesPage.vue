<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";


import { ApiRequestError } from "../services/api";
import { categoriesService } from "../services/categories.service";
import { useAuthStore } from "../stores/auth.store";

import type {
  Category,
  CategoryContentType,
  CreateCategoryPayload,
  UpdateCategoryPayload,
} from "../types/category";

interface CategoryTreeItem extends Category {
  children: CategoryTreeItem[];
  depth: number;
}

const authStore = useAuthStore();
const router = useRouter();

const categories = ref<Category[]>([]);
const loading = ref(false);
const saving = ref(false);
const deleting = ref(false);

const errorMessage = ref("");
const successMessage = ref("");

const search = ref("");
const selectedType = ref<CategoryContentType>("ARTICLE");

const showForm = ref(false);
const editingCategoryId = ref<string | null>(null);
const deletingCategory = ref<Category | null>(null);

const expandedIds = ref<Set<string>>(new Set());

const name = ref("");
const slug = ref("");
const description = ref("");
const parentId = ref("");

const canRead = computed(() => authStore.hasPermission("categories.read"));

const canManage = computed(() =>
  authStore.hasPermission("categories.manage"),
);

const isEditing = computed(() => Boolean(editingCategoryId.value));

const categoryTypeLabel = computed(() =>
  selectedType.value === "ARTICLE" ? "Статьи" : "Новости",
);

const filteredCategories = computed(() => {
  const query = search.value.trim().toLowerCase();

  if (!query) {
    return categories.value;
  }

  return categories.value.filter((category) => {
    return (
      category.name.toLowerCase().includes(query) ||
      category.slug.toLowerCase().includes(query) ||
      (category.description ?? "").toLowerCase().includes(query)
    );
  });
});

const categoryTree = computed<CategoryTreeItem[]>(() => {
  const source = filteredCategories.value;
  const sourceIds = new Set(source.map((item) => item.id));

  const childrenMap = new Map<string | null, Category[]>();

  for (const category of source) {
    const parent =
      category.parentId && sourceIds.has(category.parentId)
        ? category.parentId
        : null;

    const children = childrenMap.get(parent) ?? [];
    children.push(category);
    childrenMap.set(parent, children);
  }

  function buildTree(
    parent: string | null,
    depth: number,
    ancestors: Set<string>,
  ): CategoryTreeItem[] {
    const children = childrenMap.get(parent) ?? [];

    return children.map((category) => {
      const nextAncestors = new Set(ancestors);
      nextAncestors.add(category.id);

      const nested = nextAncestors.has(category.id)
        ? buildTree(category.id, depth + 1, nextAncestors)
        : [];

      return {
        ...category,
        depth,
        children: nested,
      };
    });
  }

  return buildTree(null, 0, new Set());
});

const visibleCategories = computed<CategoryTreeItem[]>(() => {
  const result: CategoryTreeItem[] = [];

  function visit(items: CategoryTreeItem[]) {
    for (const item of items) {
      result.push(item);

      if (item.children.length > 0 && expandedIds.value.has(item.id)) {
        visit(item.children);
      }
    }
  }

  visit(categoryTree.value);

  return result;
});

const availableParents = computed(() => {
  const excludedIds = new Set<string>();

  if (editingCategoryId.value) {
    function collectDescendants(id: string) {
      const children = categories.value.filter(
        (category) => category.parentId === id,
      );

      for (const child of children) {
        excludedIds.add(child.id);
        collectDescendants(child.id);
      }
    }

    excludedIds.add(editingCategoryId.value);
    collectDescendants(editingCategoryId.value);
  }

  return categories.value.filter(
    (category) =>
      category.contentType === selectedType.value &&
      !excludedIds.has(category.id),
  );
});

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

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 400) {
      return "Некорректные данные категории или родительской связи.";
    }

    if (error.status === 403) {
      return "Недостаточно прав для выполнения операции.";
    }

    if (error.status === 404) {
      return "Категория не найдена. Возможно, она была удалена.";
    }

    if (error.status === 409) {
      return error.message.includes("slug")
        ? "Категория с таким slug уже существует для этого типа контента."
        : error.message.includes("child")
          ? "Нельзя удалить категорию, у которой есть вложенные категории."
          : error.message ||
            "Операция конфликтует с текущим состоянием категории.";
    }

    return error.message || "Ошибка при обращении к серверу.";
  }

  return error instanceof Error
    ? error.message
    : "Произошла непредвиденная ошибка.";
}

async function loadCategories() {
  if (!canRead.value) {
    return;
  }

  loading.value = true;
  errorMessage.value = "";

  try {
    categories.value = await categoriesService.getAll(selectedType.value);

    const validIds = new Set(categories.value.map((item) => item.id));

    expandedIds.value = new Set(
      [...expandedIds.value].filter((id) => validIds.has(id)),
    );
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    loading.value = false;
  }
}

function resetForm() {
  name.value = "";
  slug.value = "";
  description.value = "";
  parentId.value = "";
  errorMessage.value = "";
}

function openCreateForm() {
  editingCategoryId.value = null;
  resetForm();
  showForm.value = true;
}

function openEditForm(category: Category) {
  editingCategoryId.value = category.id;

  name.value = category.name;
  slug.value = category.slug;
  description.value = category.description ?? "";
  parentId.value = category.parentId ?? "";

  errorMessage.value = "";
  showForm.value = true;
}

function closeForm() {
  if (saving.value) {
    return;
  }

  showForm.value = false;
  editingCategoryId.value = null;
  resetForm();
}

function toggleExpanded(id: string) {
  const next = new Set(expandedIds.value);

  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }

  expandedIds.value = next;
}

function expandAll() {
  expandedIds.value = new Set(
    categories.value
      .filter((category) => category._count.children > 0)
      .map((category) => category.id),
  );
}

function collapseAll() {
  expandedIds.value = new Set();
}

async function saveCategory() {
  errorMessage.value = "";

  if (!name.value.trim()) {
    errorMessage.value = "Введите название категории.";
    return;
  }

  const normalizedSlug = slug.value.trim();

  if (!normalizedSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)) {
    errorMessage.value =
      "Slug должен содержать латинские буквы, цифры и дефисы.";
    return;
  }

  if (parentId.value === editingCategoryId.value) {
    errorMessage.value = "Категория не может быть родителем самой себя.";
    return;
  }

  saving.value = true;

  try {
    if (editingCategoryId.value) {
      const payload: UpdateCategoryPayload = {
        name: name.value.trim(),
        slug: normalizedSlug,
        description: description.value.trim() || null,
        parentId: parentId.value || null,
      };

      await categoriesService.update(editingCategoryId.value, payload);
      successMessage.value = "Категория успешно обновлена.";
    } else {
      const payload: CreateCategoryPayload = {
        name: name.value.trim(),
        slug: normalizedSlug,
        contentType: selectedType.value,
        description: description.value.trim() || undefined,
        parentId: parentId.value || undefined,
      };

      await categoriesService.create(payload);
      successMessage.value = "Категория успешно создана.";
    }

    showForm.value = false;
    editingCategoryId.value = null;

    await loadCategories();
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    saving.value = false;
  }
}

function openCategoryContent(category: Category) {
  void router.push({
    name: "content",
    query: {
      categoryId: category.id,
      categoryName: category.name,
      type: category.contentType,
    },
  });
}

function requestDelete(category: Category) {
  deletingCategory.value = category;
}

function cancelDelete() {
  if (deleting.value) {
    return;
  }

  deletingCategory.value = null;
}

async function confirmDelete() {
  if (!deletingCategory.value || deleting.value) {
    return;
  }

  deleting.value = true;
  errorMessage.value = "";

  try {
    await categoriesService.remove(deletingCategory.value.id);

    successMessage.value = "Категория успешно удалена.";
    deletingCategory.value = null;

    await loadCategories();
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
    deletingCategory.value = null;
  } finally {
    deleting.value = false;
  }
}

function clearMessages() {
  errorMessage.value = "";
  successMessage.value = "";
}

function getParentName(category: Category): string {
  if (!category.parentId) {
    return "—";
  }

  return (
    categories.value.find((item) => item.id === category.parentId)?.name ??
    "Родительская категория"
  );
}

onMounted(() => {
  void loadCategories();
});
</script>

<template>
  <section class="categories-page">
    <header class="categories-page__header">
      <div>
        <span class="categories-page__eyebrow">УПРАВЛЕНИЕ КОНТЕНТОМ</span>
        <h1>Категории</h1>
        <p>Структура категорий для статей и новостей AG NEXUS CMS.</p>
      </div>

      <button
        v-if="canManage"
        type="button"
        class="categories-page__primary-button"
        @click="openCreateForm"
      >
        <span>+</span>
        Создать категорию
      </button>
    </header>

    <div
      v-if="!canRead"
      class="categories-page__state categories-page__state--error"
    >
      У вашей учётной записи нет разрешения categories.read.
    </div>

    <template v-else>
      <div
        v-if="errorMessage"
        class="categories-page__alert categories-page__alert--error"
        role="alert"
      >
        <span>{{ errorMessage }}</span>
        <button
          type="button"
          aria-label="Закрыть сообщение"
          @click="clearMessages"
        >
          ×
        </button>
      </div>

      <div
        v-if="successMessage"
        class="categories-page__alert categories-page__alert--success"
        role="status"
      >
        <span>{{ successMessage }}</span>
        <button
          type="button"
          aria-label="Закрыть сообщение"
          @click="clearMessages"
        >
          ×
        </button>
      </div>

      <div class="categories-page__toolbar">
        <div
          class="categories-page__tabs"
          role="group"
          aria-label="Тип контента"
        >
          <button
            type="button"
            :class="{ 'is-active': selectedType === 'ARTICLE' }"
            @click="
              selectedType = 'ARTICLE';
              void loadCategories();
            "
          >
            Статьи
          </button>

          <button
            type="button"
            :class="{ 'is-active': selectedType === 'NEWS' }"
            @click="
              selectedType = 'NEWS';
              void loadCategories();
            "
          >
            Новости
          </button>
        </div>

        <label class="categories-page__search">
          <span aria-hidden="true">⌕</span>
          <input
            v-model="search"
            type="search"
            placeholder="Поиск по названию или slug..."
            aria-label="Поиск категорий"
          />
        </label>

        <button
          type="button"
          class="categories-page__secondary-button"
          :disabled="loading"
          @click="loadCategories"
        >
          Обновить
        </button>
      </div>

      <div class="categories-page__tree-toolbar">
        <span>
          {{ categoryTypeLabel }} · {{ filteredCategories.length }} категорий
        </span>

        <div>
          <button type="button" @click="expandAll">Развернуть всё</button>
          <button type="button" @click="collapseAll">Свернуть всё</button>
        </div>
      </div>

      <div
        v-if="loading && categories.length === 0"
        class="categories-page__state"
      >
        Загрузка категорий...
      </div>

      <div
        v-else-if="!loading && filteredCategories.length === 0"
        class="categories-page__state"
      >
        {{ search ? "Категории не найдены." : "Категории пока не созданы." }}
      </div>

      <div v-else class="categories-page__table-wrap">
        <table class="categories-page__table">
          <thead>
            <tr>
              <th>Название</th>
              <th>Slug</th>
              <th>Материалы</th>
              <th>Вложенные</th>
              <th>Действия</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="category in visibleCategories"
              :key="category.id"
              class="categories-page__row"
              tabindex="0"
              role="link"
              :aria-label="`Открыть материалы категории ${category.name}`"
              @click="openCategoryContent(category)"
              @keydown.enter.prevent="openCategoryContent(category)"
              @keydown.space.prevent="openCategoryContent(category)"
            >
              <td>
                <div
                  class="categories-page__name-cell"
                  :style="{ paddingLeft: `${category.depth * 22}px` }"
                >
                  <button
                    v-if="category._count.children > 0"
                    type="button"
                    class="categories-page__tree-toggle"
                    :aria-label="
                      expandedIds.has(category.id)
                        ? 'Свернуть категорию'
                        : 'Развернуть категорию'
                    "
                    @click.stop="toggleExpanded(category.id)"
                  >
                    {{ expandedIds.has(category.id) ? "−" : "+" }}
                  </button>

                  <span v-else class="categories-page__tree-spacer"></span>

                  <button
                    type="button"
                    class="categories-page__category-link"
                    :aria-label="`Открыть материалы категории ${category.name}`"
                    @click.stop="openCategoryContent(category)"
                  >
                    {{ category.name }}
                  </button>
                </div>

                <small v-if="category.description">
                  {{ category.description }}
                </small>
              </td>

              <td>
                <code>{{ category.slug }}</code>
              </td>

              <td>{{ category._count.content }}</td>
              <td>{{ category._count.children }}</td>

              <td>
                <div class="categories-page__actions">
                  <button 
                  v-if="canManage"
                  type="button" 
                  @click.stop="openEditForm(category)">
                    Изменить
                  </button>

                  <button
                  v-if="canManage"
                    type="button"
                    class="is-danger"
                    @click.stop="requestDelete(category)"
                  >
                    Удалить
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <Teleport to="body">
      <div
        v-if="showForm"
        class="categories-modal-backdrop"
        @click.self="closeForm"
      >
        <section
          class="categories-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="
            isEditing ? 'Редактирование категории' : 'Создание категории'
          "
        >
          <header class="categories-modal__header">
            <div>
              <h2>
                {{ isEditing ? "Редактирование категории" : "Новая категория" }}
              </h2>
              <p>Тип контента: {{ categoryTypeLabel }}</p>
            </div>

            <button type="button" aria-label="Закрыть" @click="closeForm">
              ×
            </button>
          </header>

          <form class="categories-modal__form" @submit.prevent="saveCategory">
            <label>
              Название
              <input
                v-model="name"
                type="text"
                maxlength="150"
                required
                placeholder="Например, Разработка"
                @input="!isEditing && (slug = generateSlug(name))"
              />
            </label>

            <label>
              Slug
              <input
                v-model="slug"
                type="text"
                maxlength="255"
                required
                placeholder="razrabotka"
              />
              <small>Латиница, цифры и дефисы.</small>
            </label>

            <label>
              Родительская категория
              <select v-model="parentId">
                <option value="">Без родительской категории</option>
                <option
                  v-for="parent in availableParents"
                  :key="parent.id"
                  :value="parent.id"
                >
                  {{ parent.name }} ({{ getParentName(parent) }})
                </option>
              </select>
            </label>

            <label>
              Описание
              <textarea
                v-model="description"
                rows="3"
                placeholder="Краткое описание категории"
              />
            </label>

            <p v-if="errorMessage" class="categories-modal__error" role="alert">
              {{ errorMessage }}
            </p>

            <footer class="categories-modal__footer">
              <button
                type="button"
                class="categories-page__secondary-button"
                :disabled="saving"
                @click="closeForm"
              >
                Отмена
              </button>

              <button
                type="submit"
                class="categories-page__primary-button"
                :disabled="saving"
              >
                {{ saving ? "Сохранение..." : "Сохранить" }}
              </button>
            </footer>
          </form>
        </section>
      </div>

      <div
        v-if="deletingCategory"
        class="categories-modal-backdrop"
        @click.self="cancelDelete"
      >
        <section
          class="categories-modal categories-modal--confirm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="categories-delete-title"
        >
          <h2 id="categories-delete-title">Удалить категорию?</h2>

          <p>
            Категория «{{ deletingCategory.name }}» будет удалена. Если у неё
            есть вложенные категории, сервер отклонит операцию.
          </p>

          <footer class="categories-modal__footer">
            <button
              type="button"
              class="categories-page__secondary-button"
              :disabled="deleting"
              @click="cancelDelete"
            >
              Отмена
            </button>

            <button
              type="button"
              class="categories-page__danger-button"
              :disabled="deleting"
              @click="confirmDelete"
            >
              {{ deleting ? "Удаление..." : "Удалить" }}
            </button>
          </footer>
        </section>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.categories-page {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 18px;
}

.categories-page__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.categories-page__eyebrow {
  display: block;
  margin-bottom: 8px;
  color: #7882b3;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.2px;
}

.categories-page__header h1 {
  margin: 0;
  color: #252a38;
  font-size: 23px;
  font-weight: 650;
}

.categories-page__header p {
  margin: 7px 0 0;
  color: #858b99;
  font-size: 12px;
}

.categories-page__primary-button,
.categories-page__secondary-button,
.categories-page__danger-button {
  min-height: 37px;
  padding: 0 13px;
  border: 1px solid transparent;
  border-radius: 7px;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
}

.categories-page__primary-button {
  background: #30364a;
  color: #fff;
}

.categories-page__primary-button span {
  margin-right: 5px;
  font-size: 16px;
}

.categories-page__secondary-button {
  border-color: #e3e6ed;
  background: #fff;
  color: #626a7d;
}

.categories-page__danger-button {
  background: #b64242;
  color: #fff;
}

.categories-page button:disabled {
  cursor: wait;
  opacity: 0.55;
}

.categories-page__toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: #fff;
}

.categories-page__tabs {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 7px;
  background: #f1f2f6;
}

.categories-page__tabs button {
  min-height: 31px;
  padding: 0 12px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #73798a;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
}

.categories-page__tabs button.is-active {
  background: #fff;
  color: #30364a;
  box-shadow: 0 1px 3px rgb(20 25 40 / 10%);
}

.categories-page__search {
  display: flex;
  min-width: 150px;
  height: 37px;
  flex: 1;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border: 1px solid #e2e5ec;
  border-radius: 7px;
  color: #9298a6;
}

.categories-page__search input {
  width: 100%;
  border: 0;
  outline: 0;
  color: #34384a;
  font: inherit;
  font-size: 11px;
}

.categories-page__tree-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: #858b99;
  font-size: 10px;
}

.categories-page__tree-toolbar div {
  display: flex;
  gap: 12px;
}

.categories-page__tree-toolbar button {
  padding: 3px 0;
  border: 0;
  background: transparent;
  color: #626d9f;
  cursor: pointer;
  font: inherit;
  font-size: 10px;
}

.categories-page__table-wrap {
  overflow-x: auto;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: #fff;
}

.categories-page__table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.categories-page__table th {
  padding: 13px 15px;
  border-bottom: 1px solid #eceef2;
  background: #fafbfc;
  color: #858b99;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.categories-page__table td {
  padding: 13px 15px;
  border-bottom: 1px solid #f0f1f4;
  color: #555b69;
  font-size: 11px;
  vertical-align: middle;
}

.categories-page__table tr:last-child td {
  border-bottom: 0;
}
.categories-page__row {
  cursor: pointer;
  transition: background 0.15s;
}

.categories-page__row:hover {
  background: #f7f8fc;
}

.categories-page__row:focus-visible {
  outline: 2px solid #858fca;
  outline-offset: -2px;
}

.categories-page__row .categories-page__actions {
  cursor: default;
}

.categories-page__name-cell {
  display: flex;
  min-width: 180px;
  align-items: center;
  gap: 8px;
}

.categories-page__name-cell strong,
.categories-page__category-link {
  color: #34394a;
  font-size: 11px;
  font-weight: 600;
}

.categories-page__category-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: #4e5d9a;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  text-align: left;
}

.categories-page__category-link:hover {
  color: #30364a;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.categories-page__table td small {
  display: block;
  margin: 5px 0 0 30px;
  color: #969cab;
  font-size: 10px;
}

.categories-page__tree-toggle,
.categories-page__tree-spacer {
  display: grid;
  width: 19px;
  height: 19px;
  flex: 0 0 19px;
  place-items: center;
}

.categories-page__tree-toggle {
  border: 1px solid #e1e4eb;
  border-radius: 4px;
  background: #fff;
  color: #626a7d;
  cursor: pointer;
}

.categories-page__tree-spacer {
  border: 1px solid transparent;
}

.categories-page__table code {
  padding: 3px 5px;
  border-radius: 4px;
  background: #f3f4f7;
  color: #68708b;
  font-size: 10px;
}

.categories-page__actions {
  display: flex;
  gap: 10px;
  white-space: nowrap;
}

.categories-page__actions button {
  padding: 4px 0;
  border: 0;
  background: transparent;
  color: #626d9f;
  cursor: pointer;
  font: inherit;
  font-size: 10px;
}

.categories-page__actions button.is-danger {
  color: #b64242;
}

.categories-page__state {
  display: grid;
  min-height: 150px;
  place-items: center;
  padding: 24px;
  border: 1px solid #e9ebf0;
  border-radius: 10px;
  background: #fff;
  color: #9298a6;
  font-size: 12px;
  text-align: center;
}

.categories-page__state--error {
  border-color: #f0d1d1;
  background: #fff5f5;
  color: #a63e3e;
}

.categories-page__alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid;
  border-radius: 8px;
  font-size: 12px;
}

.categories-page__alert button {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 19px;
}

.categories-page__alert--success {
  border-color: #cce8d7;
  background: #f1faf4;
  color: #287348;
}

.categories-page__alert--error {
  border-color: #f0d1d1;
  background: #fff5f5;
  color: #a63e3e;
}

.categories-modal-backdrop {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  place-items: center;
  overflow-y: auto;
  padding: 20px;
  background: rgb(20 24 35 / 48%);
}

.categories-modal {
  width: min(100%, 520px);
  max-height: calc(100vh - 40px);
  overflow-y: auto;
  padding: 22px;
  border: 1px solid #e9ebf0;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 20px 70px rgb(20 24 35 / 18%);
}

.categories-modal__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 15px;
  margin-bottom: 20px;
}

.categories-modal__header h2,
.categories-modal--confirm h2 {
  margin: 0;
  color: #30364a;
  font-size: 17px;
  font-weight: 650;
}

.categories-modal__header p {
  margin: 6px 0 0;
  color: #858b99;
  font-size: 11px;
}

.categories-modal__header > button {
  border: 0;
  background: transparent;
  color: #858b99;
  cursor: pointer;
  font-size: 22px;
}

.categories-modal__form {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.categories-modal__form label {
  display: flex;
  flex-direction: column;
  gap: 7px;
  color: #555b69;
  font-size: 11px;
  font-weight: 600;
}

.categories-modal__form input,
.categories-modal__form select,
.categories-modal__form textarea {
  width: 100%;
  min-height: 39px;
  padding: 9px 11px;
  border: 1px solid #e2e5ec;
  border-radius: 7px;
  outline: 0;
  background: #fff;
  color: #34384a;
  font: inherit;
  font-size: 11px;
}

.categories-modal__form textarea {
  resize: vertical;
}

.categories-modal__form input:focus,
.categories-modal__form select:focus,
.categories-modal__form textarea:focus {
  border-color: #858fca;
  box-shadow: 0 0 0 3px rgb(112 123 169 / 12%);
}

.categories-modal__form label small {
  color: #9298a6;
  font-size: 10px;
  font-weight: 400;
}

.categories-modal__error {
  margin: 0;
  color: #b64242;
  font-size: 11px;
  line-height: 1.5;
}

.categories-modal__footer {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 5px;
}

.categories-modal--confirm {
  width: min(100%, 420px);
}

.categories-modal--confirm p {
  margin: 12px 0 20px;
  color: #73798a;
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 700px) {
  .categories-page__header {
    align-items: flex-start;
    flex-direction: column;
  }

  .categories-page__header > button {
    width: 100%;
  }

  .categories-page__toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .categories-page__tabs {
    width: 100%;
  }

  .categories-page__tabs button {
    flex: 1;
  }

  .categories-page__tree-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
