import { apiRequest } from "./api";

import type {
  Category,
  CategoryContentType,
  CreateCategoryPayload,
  UpdateCategoryPayload,
} from "../types/category";

export const categoriesService = {
  getAll(contentType?: CategoryContentType): Promise<Category[]> {
    const params = new URLSearchParams();

    if (contentType) {
      params.set("contentType", contentType);
    }

    const query = params.toString();

    return apiRequest<Category[]>(`/categories${query ? `?${query}` : ""}`);
  },

  getOne(id: string): Promise<Category> {
    return apiRequest<Category>(`/categories/${encodeURIComponent(id)}`);
  },

  create(payload: CreateCategoryPayload): Promise<Category> {
    return apiRequest<Category>("/categories", {
      method: "POST",
      body: JSON.stringify(payload),
      csrf: true,
    });
  },

  update(id: string, payload: UpdateCategoryPayload): Promise<Category> {
    return apiRequest<Category>(`/categories/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
      csrf: true,
    });
  },

  remove(id: string): Promise<{ success: boolean }> {
    return apiRequest<{ success: boolean }>(
      `/categories/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        csrf: true,
      },
    );
  },
};
