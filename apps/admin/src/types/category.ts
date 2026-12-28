export type CategoryContentType = "ARTICLE" | "NEWS";

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  contentType: CategoryContentType;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
  _count: {
    children: number;
    content: number;
  };
}

export interface CreateCategoryPayload {
  name: string;
  slug: string;
  contentType: CategoryContentType;
  description?: string;
  parentId?: string;
}

export interface UpdateCategoryPayload {
  name?: string;
  slug?: string;
  contentType?: CategoryContentType;
  description?: string | null;
  parentId?: string | null;
}
