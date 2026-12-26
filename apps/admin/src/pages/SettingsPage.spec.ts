import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

import SettingsPage from "./SettingsPage.vue";
import { useAuthStore } from "../stores/auth.store";
import { settingsService } from "../services/settings.service";

import type { SystemSetting } from "../types/settings";

vi.mock("../services/settings.service", () => ({
  settingsService: {
    getAll: vi.fn(),
    getOne: vi.fn(),
    update: vi.fn(),
  },
}));

const mockedSettingsService = vi.mocked(settingsService);

const settingFixture: SystemSetting = {
  id: "setting-id",
  key: "site.name",
  value: "AG NEXUS",
  isPublic: false,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

function mountPage() {
  const pinia = createPinia();
  setActivePinia(pinia);

  const authStore = useAuthStore();

  authStore.user = {
    id: "user-id",
    email: "admin@example.com",
    displayName: "Admin",
    roles: ["SUPER_ADMIN"],
    permissions: ["settings.read", "settings.manage"],
  };

  return mount(SettingsPage, {
    global: {
      plugins: [pinia],
    },
  });
}

describe("SettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedSettingsService.getAll.mockResolvedValue([settingFixture]);
  });

  it("loads and displays settings", async () => {
    const wrapper = mountPage();

    await flushPromises();

    expect(mockedSettingsService.getAll).toHaveBeenCalledOnce();
    expect(wrapper.text()).toContain("site.name");
    expect(wrapper.text()).toContain("AG NEXUS");
  });

  it("filters settings by key", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper.get('input[aria-label="Поиск настроек"]').setValue("missing");

    expect(wrapper.text()).toContain(
      "Настройки по заданному запросу не найдены.",
    );
  });

  it("saves a changed JSON value", async () => {
    const wrapper = mountPage();

    mockedSettingsService.update.mockResolvedValue({
      ...settingFixture,
      value: "New name",
    });

    await flushPromises();

    await wrapper
      .get('textarea[aria-label="JSON-значение настройки"]')
      .setValue('"New name"');

    await wrapper.get(".setting-card__button--primary").trigger("click");

    await flushPromises();

    expect(mockedSettingsService.update).toHaveBeenCalledWith("site.name", {
      value: "New name",
    });

    expect(wrapper.text()).toContain("успешно обновлена");
  });

  it("does not submit invalid JSON", async () => {
    const wrapper = mountPage();

    await flushPromises();

    await wrapper
      .get('textarea[aria-label="JSON-значение настройки"]')
      .setValue("{invalid");

    await wrapper.get(".setting-card__button--primary").trigger("click");

    expect(mockedSettingsService.update).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Некорректный JSON");
  });

  it("does not load settings without read permission", async () => {
    const pinia = createPinia();
    setActivePinia(pinia);

    const authStore = useAuthStore();

    authStore.user = {
      id: "user-id",
      email: "editor@example.com",
      displayName: "Editor",
      roles: ["EDITOR"],
      permissions: [],
    };

    const wrapper = mount(SettingsPage, {
      global: {
        plugins: [pinia],
      },
    });

    await flushPromises();

    expect(mockedSettingsService.getAll).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("settings.read");
  });
});
