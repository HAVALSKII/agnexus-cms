import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ContentFormModal from "./ContentFormModal.vue";
import { contentService } from "../../services/content.service";
import type { ContentItem } from "../../types/content";
import { createPinia, setActivePinia } from "pinia";
import { useAuthStore } from "../../stores/auth.store";
import { categoriesService } from "../../services/categories.service";

vi.mock("../../services/content.service", () => ({
  contentService: {
    getOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("../../services/categories.service", () => ({
  categoriesService: {
    getAll: vi.fn(),
    getOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));

const ContentEditorStub = {
  name: "ContentEditor",
  props: ["modelValue", "disabled"],
  emits: ["update:modelValue"],
  template: '<div class="content-editor-stub" />',
};

describe("ContentFormModal", () => {
  let wrapper: ReturnType<typeof mount>;

  beforeEach(() => {
    vi.clearAllMocks();
    const pinia = createPinia();
    setActivePinia(pinia);

    const authStore = useAuthStore();

    authStore.user = {
      id: "user-123",
      email: "editor@example.com",
      displayName: "Editor",
      roles: ["EDITOR"],
      permissions: ["categories.read", "categories.manage"],
    };

    vi.mocked(categoriesService.getAll).mockResolvedValue([]);

    vi.mocked(contentService.create).mockResolvedValue({} as ContentItem);
    vi.mocked(contentService.update).mockResolvedValue({} as ContentItem);
  });

  afterEach(() => {
    wrapper?.unmount();
    document.body.innerHTML = "";
  });

  function mountForm(contentId: string | null = null) {
    wrapper = mount(ContentFormModal, {
      attachTo: document.body,
      props: {
        modelValue: true,
        contentId,
      },
      global: {
        stubs: {
          ContentEditor: ContentEditorStub,
        },
      },
    });

    return wrapper;
  }

  function getElement<T extends HTMLElement>(selector: string): T {
    const element = document.body.querySelector<T>(selector);

    if (!element) {
      throw new Error(`Элемент не найден: ${selector}`);
    }

    return element;
  }

  async function setValue(selector: string, value: string): Promise<void> {
    const element = getElement<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >(selector);

    element.value = value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));

    await flushPromises();
  }

  async function submitForm(): Promise<void> {
    const form = getElement<HTMLFormElement>("form");

    form.dispatchEvent(
      new Event("submit", {
        bubbles: true,
        cancelable: true,
      }),
    );

    await flushPromises();
  }

  function createExistingContent(body: Record<string, unknown>): ContentItem {
    return {
      id: "content-123",
      type: "ARTICLE",
      status: "DRAFT",
      slug: "old-slug",
      title: "Старая статья",
      excerpt: null,
      body,
      authorId: "user-123",
      categoryId: null,
      author: {
        id: "user-123",
        displayName: "Автор",
      },
      category: null,
      articleDetails: null,
      newsDetails: null,
      readingTime: null,
      publishedAt: null,
      scheduledAt: null,
      createdAt: "2026-12-20T08:00:00.000Z",
      updatedAt: "2026-12-20T08:00:00.000Z",
    };
  }

  it("отображает форму создания материала и визуальный редактор", async () => {
    const wrapper = mountForm();

    await flushPromises();

    expect(document.body.textContent).toContain("Новый материал");
    expect(document.body.textContent).toContain("Название");
    expect(document.body.textContent).toContain("Slug");
    expect(document.body.textContent).toContain("Содержимое");
    expect(document.body.querySelector(".content-editor-stub")).not.toBeNull();

    expect(wrapper.exists()).toBe(true);
  });

  it("не сохраняет материал без названия", async () => {
    const wrapper = mountForm();

    await flushPromises();
    await submitForm();

    expect(document.body.textContent).toContain("Введите название материала.");
    expect(contentService.create).not.toHaveBeenCalled();
    expect(wrapper.emitted("saved")).toBeUndefined();
  });

  it("создаёт материал с пустым документом Tiptap", async () => {
    const wrapper = mountForm();

    await flushPromises();

    await setValue('input[placeholder="Введите название"]', "Новая статья");
    await setValue('input[placeholder="material-slug"]', "novaya-statya");

    await submitForm();

    expect(contentService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "ARTICLE",
        title: "Новая статья",
        slug: "novaya-statya",
        body: {
          type: "doc",
          content: [{ type: "paragraph" }],
        },
        articleDetails: {},
      }),
    );

    expect(wrapper.emitted("saved")).toHaveLength(1);
    expect(wrapper.emitted("update:modelValue")).toContainEqual([false]);
  });

  it("передаёт изменённый документ Tiptap при создании", async () => {
    const wrapper = mountForm();

    await flushPromises();

    const editor = wrapper.findComponent({ name: "ContentEditor" });

    editor.vm.$emit("update:modelValue", {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Текст статьи" }],
        },
      ],
    });

    await setValue('input[placeholder="Введите название"]', "Новая статья");
    await setValue('input[placeholder="material-slug"]', "novaya-statya");

    await submitForm();

    expect(contentService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Текст статьи" }],
            },
          ],
        },
      }),
    );
  });

  it("не отправляет body при обновлении только метаданных", async () => {
    vi.mocked(contentService.getOne).mockResolvedValue(
      createExistingContent({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Существующий текст" }],
          },
        ],
      }),
    );

    const wrapper = mountForm("content-123");

    await flushPromises();

    await setValue(
      'input[placeholder="Введите название"]',
      "Обновлённая статья",
    );

    await submitForm();

    expect(contentService.update).toHaveBeenCalledWith(
      "content-123",
      expect.objectContaining({
        title: "Обновлённая статья",
        slug: "old-slug",
      }),
    );

    const payload = vi.mocked(contentService.update).mock.calls[0][1];

    expect(payload).not.toHaveProperty("body");
    expect(wrapper.emitted("saved")).toHaveLength(1);
  });

  it("сохраняет изменённый body при редактировании", async () => {
    vi.mocked(contentService.getOne).mockResolvedValue(
      createExistingContent({
        type: "doc",
        content: [{ type: "paragraph" }],
      }),
    );

    const wrapper = mountForm("content-123");

    await flushPromises();

    const updatedBody = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Новый текст" }],
        },
      ],
    };

    wrapper
      .findComponent({ name: "ContentEditor" })
      .vm.$emit("update:modelValue", updatedBody);

    await submitForm();

    expect(contentService.update).toHaveBeenCalledWith(
      "content-123",
      expect.objectContaining({
        body: updatedBody,
      }),
    );
  });

  it("не затирает старый формат body при редактировании метаданных", async () => {
    const legacyBody = {
      blocks: [],
    };

    vi.mocked(contentService.getOne).mockResolvedValue(
      createExistingContent(legacyBody),
    );

    const wrapper = mountForm("content-123");

    await flushPromises();

    expect(document.body.textContent).toContain(
      "старый или неподдерживаемый формат",
    );

    await setValue(
      'input[placeholder="Введите название"]',
      "Обновлённая статья",
    );

    await submitForm();

    expect(contentService.update).toHaveBeenCalled();

    const payload = vi.mocked(contentService.update).mock.calls[0][1];

    expect(payload).not.toHaveProperty("body");
    expect(wrapper.emitted("saved")).toHaveLength(1);
  });
});
