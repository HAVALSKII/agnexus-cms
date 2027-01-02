import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import ContentPage from "./ContentPage.vue";
import { contentService } from "../services/content.service";
import { useAuthStore } from "../stores/auth.store";

import type { ContentItem, ContentListResponse } from "../types/content";

vi.mock("../services/content.service", () => ({
  contentService: {
    getAll: vi.fn(),
    submitReview: vi.fn(),
    returnToDraft: vi.fn(),
    publish: vi.fn(),
    unpublish: vi.fn(),
    archive: vi.fn(),
    restore: vi.fn(),
    remove: vi.fn(),
  },
}));

const mockedContentService = vi.mocked(contentService);

const contentFixture: ContentItem = {
  id: "content-id",
  type: "ARTICLE",
  status: "DRAFT",
  slug: "test-article",
  title: "Тестовая статья",
  excerpt: "Описание тестовой статьи",
  authorId: "author-id",
  categoryId: "category-id",
  author: {
    id: "author-id",
    displayName: "Тестовый автор",
  },
  category: {
    id: "category-id",
    name: "Разработка",
  },
  articleDetails: null,
  newsDetails: null,
  readingTime: 3,
  publishedAt: null,
  scheduledAt: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-25T12:00:00.000Z",
  body: {},
};

const contentResponse: ContentListResponse = {
  items: [contentFixture],
  pagination: {
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
  },
};

async function mountPage(
  permissions: string[] = [
    "content.read",
    "content.create",
    "content.update",
    "content.publish",
  ],
) {
  const pinia = createPinia();
  setActivePinia(pinia);

  const authStore = useAuthStore();

  authStore.user = {
    id: "user-id",
    email: "admin@example.com",
    displayName: "Admin",
    roles: ["SUPER_ADMIN"],
    permissions,
  };

  const router: Router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/content",
        name: "content",
        component: ContentPage,
      },
      {
        path: "/content/:id/preview",
        name: "content-preview",
        component: { template: "<div>Предпросмотр</div>" },
      },
    ],
  });

  await router.push("/content");
  await router.isReady();

  const wrapper = mount(ContentPage, {
    global: {
      plugins: [pinia, router],
    },
  });

  await flushPromises();

  return { wrapper, router };
}

describe("ContentPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();

    mockedContentService.getAll.mockResolvedValue(contentResponse);
  });

  mockedContentService.remove.mockResolvedValue({
    success: true,
  });

  it("loads and displays content in the table and mobile card markup", async () => {
    const { wrapper } = await mountPage();

    expect(mockedContentService.getAll).toHaveBeenCalledOnce();

    expect(wrapper.find(".content-table").exists()).toBe(true);
    expect(wrapper.find(".content-mobile-list").exists()).toBe(true);

    expect(wrapper.find(".content-mobile-card").exists()).toBe(true);
    expect(wrapper.find(".content-mobile-card").text()).toContain(
      "Тестовая статья",
    );
    expect(wrapper.find(".content-mobile-card").text()).toContain(
      "test-article",
    );
    expect(wrapper.find(".content-mobile-card").text()).toContain("Разработка");
    expect(wrapper.find(".content-mobile-card").text()).toContain(
      "Тестовый автор",
    );
  });

  it("opens the preview when the user has content.read permission", async () => {
    const { wrapper, router } = await mountPage();

    await wrapper
      .find(".content-mobile-card [aria-label='Просмотреть']")
      .trigger("click");

    await flushPromises();

    expect(router.currentRoute.value.name).toBe("content-preview");
    expect(router.currentRoute.value.params.id).toBe("content-id");
  });

  it("shows lifecycle actions according to user permissions", async () => {
    const { wrapper } = await mountPage(["content.update"]);

    const mobileCard = wrapper.find(".content-mobile-card");

    expect(mobileCard.find('[aria-label="Редактировать"]').exists()).toBe(true);

    expect(
      mobileCard.find('[aria-label="Отправить на проверку"]').exists(),
    ).toBe(true);

    expect(mobileCard.find('[aria-label="Опубликовать"]').exists()).toBe(false);

    expect(mobileCard.find('[aria-label="Переместить в архив"]').exists()).toBe(
      false,
    );
  });

  it("does not show preview, edit or lifecycle actions without permissions", async () => {
    const { wrapper } = await mountPage([]);

    const mobileCard = wrapper.find(".content-mobile-card");

    expect(mobileCard.find(".content-mobile-card__actions").exists()).toBe(
      false,
    );

    expect(mobileCard.find('[aria-label="Просмотреть"]').exists()).toBe(false);

    expect(mobileCard.find('[aria-label="Редактировать"]').exists()).toBe(
      false,
    );
  });

  it("keeps the existing search and filter controls", async () => {
    const { wrapper } = await mountPage();

    expect(wrapper.find('input[aria-label="Поиск материалов"]').exists()).toBe(
      true,
    );

    expect(wrapper.find('select[aria-label="Фильтр по типу"]').exists()).toBe(
      true,
    );

    expect(
      wrapper.find('select[aria-label="Фильтр по статусу"]').exists(),
    ).toBe(true);
  });

  it("sends selected filters to the content service", async () => {
    vi.useFakeTimers();

    const { wrapper } = await mountPage();

    await wrapper
      .get('select[aria-label="Фильтр по типу"]')
      .setValue("ARTICLE");

    await wrapper
      .get('select[aria-label="Фильтр по статусу"]')
      .setValue("DRAFT");

    await vi.advanceTimersByTimeAsync(350);
    await flushPromises();

    expect(mockedContentService.getAll).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
      search: undefined,
      type: "ARTICLE",
      status: "DRAFT",
    });
  });
  it("shows delete action only with content.delete permission", async () => {
    const withoutPermission = await mountPage(["content.read"]);

    expect(
      withoutPermission.wrapper
        .find('.content-mobile-card [aria-label="Удалить материал"]')
        .exists(),
    ).toBe(false);

    withoutPermission.wrapper.unmount();

    const withPermission = await mountPage(["content.read", "content.delete"]);

    expect(
      withPermission.wrapper
        .find('.content-mobile-card [aria-label="Удалить материал"]')
        .exists(),
    ).toBe(true);
  });

  it("deletes content after confirmation and reloads the list", async () => {
    const { wrapper } = await mountPage(["content.read", "content.delete"]);

    await wrapper
      .get('.content-mobile-card [aria-label="Удалить материал"]')
      .trigger("click");

    await flushPromises();

    expect(document.body.textContent).toContain("Удалить материал?");
    expect(document.body.textContent).toContain("Тестовая статья");

    const confirmButton = Array.from(
      document.body.querySelectorAll("button"),
    ).find((button) => button.textContent?.includes("Удалить материал"));

    expect(confirmButton).toBeDefined();

    confirmButton?.click();

    await flushPromises();

    expect(mockedContentService.remove).toHaveBeenCalledWith("content-id");
    expect(mockedContentService.getAll).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).toContain("Материал перемещён в удалённые.");

    wrapper.unmount();
  });
});
