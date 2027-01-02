import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

import MediaPage from "./MediaPage.vue";
import { mediaService } from "../services/media.service";
import { useAuthStore } from "../stores/auth.store";

import type { MediaItem, MediaListResponse } from "../types/media";

vi.mock("../services/media.service", () => ({
  mediaService: {
    getAll: vi.fn(),
    getOne: vi.fn(),
    getFileUrl: vi.fn(() => "/api/v1/media/media-id/file"),
    upload: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));

const mockedMediaService = vi.mocked(mediaService);

const mediaFixture: MediaItem = {
  id: "media-id",
  originalName: "Снимок экрана тест.png",
  storageProvider: "local",
  storageKey: "media-id.png",
  mimeType: "image/png",
  sizeBytes: 24576,
  width: 1200,
  height: 800,
  altText: null,
  uploadedBy: "user-id",
  createdAt: "2027-01-02T09:00:00.000Z",
  deletedAt: null,
};

const mediaResponse: MediaListResponse = {
  items: [mediaFixture],
  total: 1,
  page: 1,
  limit: 20,
  totalPages: 1,
};

function mountPage(
  permissions: string[] = ["media.read", "media.upload", "media.delete"],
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

  return mount(MediaPage, {
    global: {
      plugins: [pinia],
    },
  });
}

describe("MediaPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockedMediaService.getAll.mockResolvedValue(mediaResponse);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(["image"], { type: "image/png" }),
      }),
    );

    vi.spyOn(URL, "createObjectURL").mockReturnValue(
      "blob:http://localhost/test-image",
    );

    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  });

  it("loads and displays media files", async () => {
    const wrapper = mountPage();

    await flushPromises();

    expect(mockedMediaService.getAll).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      search: "",
    });

    expect(wrapper.text()).toContain("Снимок экрана тест.png");
    expect(wrapper.text()).toContain("Всего файлов: 1");

    expect(wrapper.find(".media-card").exists()).toBe(true);
    expect(wrapper.find(".media-card img").exists()).toBe(true);

    wrapper.unmount();
  });

  it("does not load media without read permission", async () => {
    const wrapper = mountPage([]);

    await flushPromises();

    expect(mockedMediaService.getAll).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("media.read");
    expect(wrapper.find(".media-page__upload").exists()).toBe(false);

    wrapper.unmount();
  });

  it("shows upload control according to permissions", async () => {
    const wrapper = mountPage(["media.read"]);

    await flushPromises();

    expect(wrapper.find(".media-page__upload").exists()).toBe(false);
    expect(wrapper.find(".media-card").exists()).toBe(true);

    wrapper.unmount();
  });

  it("searches media by filename", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper
      .get('input[aria-label="Поиск медиафайлов"]')
      .setValue("Снимок");

    await wrapper.get(".media-page__toolbar").trigger("submit");

    await flushPromises();

    expect(mockedMediaService.getAll).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
      search: "Снимок",
    });

    wrapper.unmount();
  });

  it("changes pagination page", async () => {
    mockedMediaService.getAll
      .mockResolvedValueOnce({
        ...mediaResponse,
        total: 21,
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        ...mediaResponse,
        page: 2,
        total: 21,
        totalPages: 2,
      });

    const wrapper = mountPage();

    await flushPromises();

    const nextButton = wrapper
      .findAll(".media-page__pagination button")
      .find((button) => button.text() === "Далее");

    expect(nextButton).toBeDefined();

    await nextButton!.trigger("click");
    await flushPromises();

    expect(mockedMediaService.getAll).toHaveBeenLastCalledWith({
      page: 2,
      limit: 20,
      search: "",
    });

    wrapper.unmount();
  });

  it("does not show delete action without media.delete permission", async () => {
    const wrapper = mountPage(["media.read", "media.upload"]);

    await flushPromises();

    expect(wrapper.find(".media-card__actions .is-danger").exists()).toBe(
      false,
    );

    wrapper.unmount();
  });
});
