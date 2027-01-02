import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "./api";
import { mediaService } from "./media.service";

vi.mock("./api", () => ({
  apiRequest: vi.fn(),
}));

const mockedApiRequest = vi.mocked(apiRequest);

describe("mediaService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads media without query parameters", async () => {
    const response = {
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    };

    mockedApiRequest.mockResolvedValue(response);

    await expect(mediaService.getAll()).resolves.toEqual(response);

    expect(mockedApiRequest).toHaveBeenCalledWith("/media");
  });

  it("builds media search and pagination query", async () => {
    mockedApiRequest.mockResolvedValue({
      items: [],
      total: 0,
      page: 2,
      limit: 20,
      totalPages: 0,
    });

    await mediaService.getAll({
      page: 2,
      limit: 20,
      search: "  logo  ",
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/media?page=2&limit=20&search=logo",
    );
  });

  it("uploads a file using FormData and CSRF protection", async () => {
    const file = new File(["image"], "logo.png", {
      type: "image/png",
    });

    mockedApiRequest.mockResolvedValue({
      id: "media-id",
      originalName: "logo.png",
    });

    await mediaService.upload(file);

    const [path, options] = mockedApiRequest.mock.calls[0];

    expect(path).toBe("/media");
    expect(options?.method).toBe("POST");
    expect(options?.csrf).toBe(true);
    expect(options?.body).toBeInstanceOf(FormData);
    expect((options?.body as FormData).get("file")).toBe(file);
  });

  it("updates ALT text with CSRF protection", async () => {
    mockedApiRequest.mockResolvedValue({
      id: "media-id",
      altText: "Company logo",
    });

    await mediaService.update("media-id", {
      altText: "Company logo",
    });

    expect(mockedApiRequest).toHaveBeenCalledWith("/media/media-id", {
      method: "PATCH",
      body: JSON.stringify({
        altText: "Company logo",
      }),
      csrf: true,
    });
  });

  it("deletes media with CSRF protection", async () => {
    mockedApiRequest.mockResolvedValue({
      success: true,
    });

    await mediaService.remove("media-id");

    expect(mockedApiRequest).toHaveBeenCalledWith("/media/media-id", {
      method: "DELETE",
      csrf: true,
    });
  });
});
