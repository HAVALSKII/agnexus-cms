import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { h } from "vue";

import ContentPreviewPage from "./ContentPreviewPage.vue";
import { contentService } from "../services/content.service";
import { useAuthStore } from "../stores/auth.store";

import type { ContentItem } from "../types/content";

vi.mock("../services/content.service", () => ({
  contentService: {
    getOne: vi.fn(),
  },
}));

const mockedContentService = vi.mocked(contentService);

const item: ContentItem = {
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
  articleDetails: {
    contentId: "content-id",
    contentGoal: "Объяснить технологию",
    targetAudience: "Разработчики",
    keyTakeaway: "Главный вывод",
  },
  newsDetails: null,
  readingTime: 3,
  publishedAt: null,
  scheduledAt: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-25T12:00:00.000Z",
  body: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Текст публикации" }],
      },
    ],
  },
};

function extractText(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map(extractText).join("");
  }

  if (!value || typeof value !== "object") {
    return "";
  }

  const node = value as Record<string, unknown>;

  const ownText = typeof node.text === "string" ? node.text : "";
  const childText = extractText(node.content);

  return `${ownText}${childText}`;
}

const ContentReadOnlyStub = {
  props: ["modelValue"],
  setup(props: { modelValue?: unknown }) {
    return () =>
      h("div", { class: "readonly-stub" }, extractText(props.modelValue));
  },
};

async function mountPage(
  permissions: string[] = ["content.read", "content.update"],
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

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/content/:id/preview",
        name: "content-preview",
        component: ContentPreviewPage,
      },
      {
        path: "/content",
        name: "content",
        component: { template: "<div>Список материалов</div>" },
      },
    ],
  });

  await router.push("/content/content-id/preview");
  await router.isReady();

  const wrapper = mount(ContentPreviewPage, {
    global: {
      plugins: [pinia, router],
      stubs: {
        ContentReadOnly: ContentReadOnlyStub,
      },
    },
  });

  await flushPromises();

  return { wrapper, router };
}

describe("ContentPreviewPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedContentService.getOne.mockResolvedValue(item);
  });

  it("loads and displays material information", async () => {
    const { wrapper } = await mountPage();

    expect(mockedContentService.getOne).toHaveBeenCalledWith("content-id");

    expect(wrapper.text()).toContain("Тестовая статья");
    expect(wrapper.text()).toContain("Описание тестовой статьи");
    expect(wrapper.text()).toContain("Тестовый автор");
    expect(wrapper.text()).toContain("Разработка");
    expect(wrapper.text()).toContain("Объяснить технологию");
    expect(wrapper.text()).toContain("Текст публикации");
  });

  it("does not request content without content.read permission", async () => {
    const { wrapper } = await mountPage(["content.update"]);

    expect(mockedContentService.getOne).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain(
      "У вас нет разрешения на просмотр материалов.",
    );
  });

  it("shows an error when content is not found", async () => {
    mockedContentService.getOne.mockRejectedValue(
      Object.assign(new Error("Not found"), { status: 404 }),
    );

    const { wrapper } = await mountPage();

    expect(wrapper.text()).toContain("Не удалось открыть материал");
  });

  it("shows edit action only with content.update permission", async () => {
    const { wrapper } = await mountPage(["content.read"]);

    expect(wrapper.find(".content-preview__edit").exists()).toBe(false);
  });

  it("shows edit action when content.update permission exists", async () => {
    const { wrapper } = await mountPage();

    expect(wrapper.find(".content-preview__edit").exists()).toBe(true);
  });

  it("returns to the content list", async () => {
    const { wrapper, router } = await mountPage();

    await wrapper.find(".content-preview__back").trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.name).toBe("content");
  });
});
