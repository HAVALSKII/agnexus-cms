import { apiRequest } from "./api";

import type {
  MediaItem,
  MediaListResponse,
  MediaQuery,
  UpdateMediaPayload,
} from "../types/media";

function buildQueryString(query: MediaQuery): string {
  const params = new URLSearchParams();

  if (query.page !== undefined) {
    params.set("page", String(query.page));
  }

  if (query.limit !== undefined) {
    params.set("limit", String(query.limit));
  }

  if (query.search?.trim()) {
    params.set("search", query.search.trim());
  }

  const queryString = params.toString();

  return queryString ? `?${queryString}` : "";
}

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api/v1"
).replace(/\/+$/, "");

export const mediaService = {
  getAll(query: MediaQuery = {}): Promise<MediaListResponse> {
    return apiRequest<MediaListResponse>(`/media${buildQueryString(query)}`);
  },

  getOne(id: string): Promise<MediaItem> {
    return apiRequest<MediaItem>(`/media/${encodeURIComponent(id)}`);
  },

  getFileUrl(id: string): string {
    return `${API_BASE_URL}/media/${encodeURIComponent(id)}/file`;
  },

  upload(file: File): Promise<MediaItem> {
    const formData = new FormData();
    formData.append("file", file);

    return apiRequest<MediaItem>("/media", {
      method: "POST",
      body: formData,
      csrf: true,
    });
  },

  update(id: string, payload: UpdateMediaPayload): Promise<MediaItem> {
    return apiRequest<MediaItem>(`/media/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
      csrf: true,
    });
  },

  remove(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(
      `/media/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        csrf: true,
      },
    );
  },
};
