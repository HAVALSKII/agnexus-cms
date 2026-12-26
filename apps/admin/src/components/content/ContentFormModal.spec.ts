import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ContentFormModal from "./ContentFormModal.vue";
import { contentService } from "../../services/content.service";
import type { ContentItem } from "../../types/content";

vi.mock("../../services/content.service", () => ({
  contentService: {
    getOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

describe("ContentFormModal", () => {
  let wrapper: ReturnType<typeof mount>;

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(contentService.create).mockResolvedValue({} as ContentItem);

    vi.mocked(contentService.update).mockResolvedValue({} as ContentItem);
  });

  afterEach(() => {
    wrapper?.unmount();
    document.body.innerHTML = "";
  });

  function mountCreateForm() {
    wrapper = mount(ContentFormModal, {
      attachTo: document.body,
      props: {
        modelValue: true,
        contentId: null,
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

  it("отображает форму создания материала", async () => {
    const wrapper = mountCreateForm();

    await flushPromises();

    expect(document.body.textContent).toContain("Новый материал");
    expect(document.body.textContent).toContain("Название");
    expect(document.body.textContent).toContain("Slug");
    expect(document.body.querySelector("form")).not.toBeNull();

    expect(wrapper.exists()).toBe(true);
  });

  it("не сохраняет материал без названия", async () => {
    const wrapper = mountCreateForm();

    await flushPromises();
    await submitForm();

    expect(document.body.textContent).toContain("Введите название материала.");

    expect(contentService.create).not.toHaveBeenCalled();

    expect(wrapper.emitted("saved")).toBeUndefined();
  });

  it("не сохраняет материал с некорректным JSON", async () => {
    mountCreateForm();

    await flushPromises();

    await setValue('input[placeholder="Введите название"]', "Новая статья");

    await setValue('input[placeholder="material-slug"]', "novaya-statya");

    await setValue(".content-form__json", "{ invalid json }");

    await submitForm();

    expect(document.body.textContent).toContain(
      "Содержимое должно быть корректным JSON-объектом.",
    );

    expect(contentService.create).not.toHaveBeenCalled();
  });

  it("создаёт материал с корректными данными", async () => {
    const wrapper = mountCreateForm();

    await flushPromises();

    await setValue('input[placeholder="Введите название"]', "Новая статья");

    await setValue('input[placeholder="material-slug"]', "novaya-statya");

    await setValue(".content-form__json", '{"blocks":[]}');

    await submitForm();

    expect(contentService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "ARTICLE",
        title: "Новая статья",
        slug: "novaya-statya",
        body: {
          blocks: [],
        },
        articleDetails: {},
      }),
    );

    expect(wrapper.emitted("saved")).toHaveLength(1);

    expect(wrapper.emitted("update:modelValue")).toContainEqual([false]);
  });

  it("загружает материал и сохраняет изменения", async () => {
    const existingContent = {
      id: "content-123",
      type: "ARTICLE",
      status: "DRAFT",
      slug: "old-slug",
      title: "Старая статья",
      excerpt: null,
      body: {
        blocks: [],
      },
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
    } as ContentItem;

    vi.mocked(contentService.getOne).mockResolvedValue(existingContent);

    const wrapper = mount(ContentFormModal, {
      attachTo: document.body,
      props: {
        modelValue: true,
        contentId: "content-123",
      },
    });

    await flushPromises();

    expect(contentService.getOne).toHaveBeenCalledWith("content-123");

    expect(document.body.textContent).toContain("Редактирование материала");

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
        body: {
          blocks: [],
        },
      }),
    );

    expect(wrapper.emitted("saved")).toHaveLength(1);
  });
});
