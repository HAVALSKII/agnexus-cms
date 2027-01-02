import { apiRequest } from "./api";

import type {
  ContentItem,
  ContentLifecycleAction,
  ContentListResponse,
  ContentQuery,
  CreateContentPayload,
  UpdateContentPayload,
} from "../types/content";

function buildQueryString(query: ContentQuery): string {
  const params = new URLSearchParams();

  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.type) params.set("type", query.type);
  if (query.status) params.set("status", query.status);
  if (query.search?.trim()) params.set("search", query.search.trim());
  if (query.categoryId) params.set("categoryId", query.categoryId);

  const queryString = params.toString();
  return queryString ? `?${queryString}` : "";
}

export const contentService = {
  getAll(query: ContentQuery = {}): Promise<ContentListResponse> {
    return apiRequest<ContentListResponse>(
      `/content${buildQueryString(query)}`,
    );
  },

  submitReview(id: string): Promise<ContentItem> {
    return this.runLifecycleAction(id, "submit-review");
  },

  returnToDraft(id: string): Promise<ContentItem> {
    return this.runLifecycleAction(id, "return-to-draft");
  },

  publish(id: string): Promise<ContentItem> {
    return this.runLifecycleAction(id, "publish");
  },

  unpublish(id: string): Promise<ContentItem> {
    return this.runLifecycleAction(id, "unpublish");
  },

  archive(id: string): Promise<ContentItem> {
    return this.runLifecycleAction(id, "archive");
  },

  restore(id: string): Promise<ContentItem> {
    return this.runLifecycleAction(id, "restore");
  },

  runLifecycleAction(
    id: string,
    action: ContentLifecycleAction,
  ): Promise<ContentItem> {
    return apiRequest<ContentItem>(
      `/content/${encodeURIComponent(id)}/${action}`,
      { method: "POST", csrf: true },
    );
  },

  getOne(id: string): Promise<ContentItem> {
    return apiRequest<ContentItem>(`/content/${encodeURIComponent(id)}`);
  },

  create(payload: CreateContentPayload): Promise<ContentItem> {
    return apiRequest<ContentItem>("/content", {
      method: "POST",
      body: JSON.stringify(payload),
      csrf: true,
    });
  },

  update(id: string, payload: UpdateContentPayload): Promise<ContentItem> {
    return apiRequest<ContentItem>(`/content/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
      csrf: true,
    });
  },

  remove(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(
      `/content/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        csrf: true,
      },
    );
  },
};
