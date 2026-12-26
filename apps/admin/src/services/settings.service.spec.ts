import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "./api";
import { settingsService } from "./settings.service";

vi.mock("./api", () => ({
  apiRequest: vi.fn(),
}));

const mockedApiRequest = vi.mocked(apiRequest);

describe("settingsService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests all settings", async () => {
    mockedApiRequest.mockResolvedValueOnce([]);

    await settingsService.getAll();

    expect(mockedApiRequest).toHaveBeenCalledWith("/settings");
  });

  it("requests a setting by encoded key", async () => {
    mockedApiRequest.mockResolvedValueOnce({});

    await settingsService.getOne("site/name");

    expect(mockedApiRequest).toHaveBeenCalledWith("/settings/site%2Fname");
  });

  it("updates a setting with PATCH and CSRF protection", async () => {
    mockedApiRequest.mockResolvedValueOnce({});

    await settingsService.update("site.name", {
      value: "AG NEXUS",
      isPublic: true,
    });

    expect(mockedApiRequest).toHaveBeenCalledWith("/settings/site.name", {
      method: "PATCH",
      body: JSON.stringify({
        value: "AG NEXUS",
        isPublic: true,
      }),
      csrf: true,
    });
  });

  it("preserves null as a JSON value", async () => {
    mockedApiRequest.mockResolvedValueOnce({});

    await settingsService.update("site.value", {
      value: null,
    });

    expect(mockedApiRequest).toHaveBeenCalledWith("/settings/site.value", {
      method: "PATCH",
      body: JSON.stringify({
        value: null,
      }),
      csrf: true,
    });
  });

  it("supports updating only the public flag", async () => {
    mockedApiRequest.mockResolvedValueOnce({});

    await settingsService.update("site.name", {
      isPublic: false,
    });

    expect(mockedApiRequest).toHaveBeenCalledWith("/settings/site.name", {
      method: "PATCH",
      body: JSON.stringify({
        isPublic: false,
      }),
      csrf: true,
    });
  });
});
