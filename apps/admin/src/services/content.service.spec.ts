import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "./api";
import { contentService } from "./content.service";

vi.mock("./api", () => ({
  apiRequest: vi.fn(),
}));

const mockedApiRequest = vi.mocked(apiRequest);

describe("contentService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests content with pagination and filters", async () => {
    mockedApiRequest.mockResolvedValueOnce({
      items: [],
      pagination: {
        page: 2,
        limit: 10,
        total: 0,
        totalPages: 0,
      },
    });

    await contentService.getAll({
      page: 2,
      limit: 10,
      type: "ARTICLE",
      status: "DRAFT",
      search: "  Nuxt  ",
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/content?page=2&limit=10&type=ARTICLE&status=DRAFT&search=Nuxt",
    );
  });

  it("does not add empty filters to the query", async () => {
    mockedApiRequest.mockResolvedValueOnce({
      items: [],
      pagination: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      },
    });

    await contentService.getAll({
      page: 1,
      limit: 20,
      search: "   ",
    });

    expect(mockedApiRequest).toHaveBeenCalledWith("/content?page=1&limit=20");
  });

  it("sends lifecycle actions with POST and CSRF protection", async () => {
    mockedApiRequest.mockResolvedValueOnce({});

    await contentService.publish("content-id");

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/content/content-id/publish",
      {
        method: "POST",
        csrf: true,
      },
    );
  });

  it("encodes content ID in lifecycle action URL", async () => {
    mockedApiRequest.mockResolvedValueOnce({});

    await contentService.archive("content/id");

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/content/content%2Fid/archive",
      {
        method: "POST",
        csrf: true,
      },
    );
  });
  it("restores archived content with POST and CSRF protection", async () => {
    mockedApiRequest.mockResolvedValueOnce({});

    await contentService.restore("content-id");

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/content/content-id/restore",
      {
        method: "POST",
        csrf: true,
      },
    );
  });
});
