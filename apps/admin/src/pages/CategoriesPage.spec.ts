import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

import CategoriesPage from "./CategoriesPage.vue";
import { categoriesService } from "../services/categories.service";
import { useAuthStore } from "../stores/auth.store";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import type { Category } from "../types/category";

vi.mock("../services/categories.service", () => ({
  categoriesService: {
    getAll: vi.fn(),
    getOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));

const mockedCategoriesService = vi.mocked(categoriesService);

const categoryFixture: Category = {
  id: "category-1",
  name: "Разработка",
  slug: "razrabotka",
  description: "Материалы о разработке",
  contentType: "ARTICLE",
  parentId: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  _count: {
    children: 1,
    content: 3,
  },
};

const childFixture: Category = {
  ...categoryFixture,
  id: "category-2",
  name: "Frontend",
  slug: "frontend",
  description: null,
  parentId: "category-1",
  _count: {
    children: 0,
    content: 2,
  },
};

function mountPage(permissions = ["categories.read", "categories.manage"]) {
  const pinia = createPinia();
  setActivePinia(pinia);

  const authStore = useAuthStore();

  authStore.user = {
    id: "user-1",
    email: "admin@example.com",
    displayName: "Admin",
    roles: ["ADMIN"],
    permissions,
  };

  const router: Router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/content",
        name: "content",
        component: { template: "<div>Материалы</div>" },
      },
    ],
  });

  return mount(CategoriesPage, {
    global: {
      plugins: [pinia, router],
      stubs: {
        Teleport: true,
      },
    },
  });
}

describe("CategoriesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockedCategoriesService.getAll.mockResolvedValue([categoryFixture]);
    mockedCategoriesService.create.mockResolvedValue(categoryFixture);
    mockedCategoriesService.update.mockResolvedValue(categoryFixture);
    mockedCategoriesService.remove.mockResolvedValue({ success: true });
  });

  it("loads categories for the selected content type", async () => {
    mountPage();

    await flushPromises();

    expect(mockedCategoriesService.getAll).toHaveBeenCalledWith("ARTICLE");
  });

  it("displays loaded categories", async () => {
    const wrapper = mountPage();

    await flushPromises();

    expect(wrapper.text()).toContain("Разработка");
    expect(wrapper.text()).toContain("razrabotka");
    expect(wrapper.text()).toContain("3");
  });

  it("does not display categories without read permission", async () => {
    const wrapper = mountPage([]);

    await flushPromises();

    expect(mockedCategoriesService.getAll).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("categories.read");
    expect(wrapper.find(".categories-page__primary-button").exists()).toBe(
      false,
    );
  });

  it("filters categories by name", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper
      .get('input[aria-label="Поиск категорий"]')
      .setValue("missing");

    expect(wrapper.text()).toContain("Категории не найдены.");
  });

  it("loads categories for NEWS when the tab is selected", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper
      .get(".categories-page__tabs button:nth-child(2)")
      .trigger("click");

    await flushPromises();

    expect(mockedCategoriesService.getAll).toHaveBeenLastCalledWith("NEWS");
  });

  it("opens the create form and creates a category", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper
      .get(".categories-page__header .categories-page__primary-button")
      .trigger("click");

    await wrapper
      .get('input[placeholder="Например, Разработка"]')
      .setValue("Новая категория");
    await wrapper
      .get('input[placeholder="razrabotka"]')
      .setValue("new-category");

    await wrapper.get(".categories-modal__form").trigger("submit");

    await flushPromises();

    expect(mockedCategoriesService.create).toHaveBeenCalledWith({
      name: "Новая категория",
      slug: "new-category",
      contentType: "ARTICLE",
      description: undefined,
      parentId: undefined,
    });

    expect(wrapper.text()).toContain("Категория успешно создана.");
  });

  it("generates slug from the category name", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper
      .get(".categories-page__header .categories-page__primary-button")
      .trigger("click");

    await wrapper
      .get('input[placeholder="Например, Разработка"]')
      .setValue("Новая категория");

    expect(
      (
        wrapper.get('input[placeholder="razrabotka"]')
          .element as HTMLInputElement
      ).value,
    ).toBe("novaya-kategoriya");
  });

  it("does not submit an invalid slug", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper
      .get(".categories-page__header .categories-page__primary-button")
      .trigger("click");

    await wrapper
      .get('input[placeholder="Например, Разработка"]')
      .setValue("Тест");
    await wrapper
      .get('input[placeholder="razrabotka"]')
      .setValue("Некорректный slug");

    await wrapper.get(".categories-modal__form").trigger("submit");

    expect(mockedCategoriesService.create).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Slug должен содержать латинские буквы");
  });

  it("shows child categories after expanding a parent", async () => {
    mockedCategoriesService.getAll.mockResolvedValue([
      categoryFixture,
      childFixture,
    ]);

    const wrapper = mountPage();

    await flushPromises();

    expect(wrapper.text()).not.toContain("Frontend");

    await wrapper
      .get('button[aria-label="Развернуть категорию"]')
      .trigger("click");

    expect(wrapper.text()).toContain("Frontend");
  });

  it("updates an existing category", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper.get(".categories-page__actions button").trigger("click");

    await wrapper
      .get('input[placeholder="Например, Разработка"]')
      .setValue("Обновлённая категория");

    await wrapper.get(".categories-modal__form").trigger("submit");

    await flushPromises();

    expect(mockedCategoriesService.update).toHaveBeenCalledWith(
      "category-1",
      expect.objectContaining({
        name: "Обновлённая категория",
        slug: "razrabotka",
      }),
    );

    expect(wrapper.text()).toContain("Категория успешно обновлена.");
  });

  it("deletes a category after confirmation", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper.get(".categories-page__actions .is-danger").trigger("click");

    expect(wrapper.text()).toContain("Удалить категорию?");

    await wrapper
      .get(".categories-modal--confirm .categories-page__danger-button")
      .trigger("click");

    await flushPromises();

    expect(mockedCategoriesService.remove).toHaveBeenCalledWith("category-1");
    expect(wrapper.text()).toContain("Категория успешно удалена.");
  });

  it("shows an API error when category loading fails", async () => {
    mockedCategoriesService.getAll.mockRejectedValue(
      new Error("Network error"),
    );

    const wrapper = mountPage();

    await flushPromises();

    expect(wrapper.text()).toContain("Network error");
  });
});
