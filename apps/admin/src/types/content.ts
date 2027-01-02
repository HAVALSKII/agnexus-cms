export type ContentType = "ARTICLE" | "NEWS";

export type ContentStatus =
  "DRAFT" | "REVIEW" | "SCHEDULED" | "PUBLISHED" | "ARCHIVED";

export interface ContentAuthor {
  id: string;
  displayName: string | null;
}

export interface ContentCategory {
  id: string;
  name: string;
}

export interface ArticleDetails {
  contentId: string;
  contentGoal: string | null;
  targetAudience: string | null;
  keyTakeaway: string | null;
}

export interface NewsDetails {
  contentId: string;
  eventDate: string | null;
  sourceSummary: string | null;
  practicalImpact: string | null;
}

export interface ContentItem {
  id: string;
  type: ContentType;
  status: ContentStatus;
  slug: string;
  title: string;
  excerpt: string | null;
  authorId: string;
  categoryId: string | null;
  author: ContentAuthor;
  category: ContentCategory | null;
  articleDetails: ArticleDetails | null;
  newsDetails: NewsDetails | null;
  readingTime: number | null;
  publishedAt: string | null;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt: string;
  body: Record<string, unknown>;
}

export interface ContentPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ContentListResponse {
  items: ContentItem[];
  pagination: ContentPagination;
}

export interface ContentQuery {
  page?: number;
  limit?: number;
  type?: ContentType;
  status?: ContentStatus;
  search?: string;
  categoryId?: string;
}

export type ContentLifecycleAction =
  | "submit-review"
  | "return-to-draft"
  | "publish"
  | "unpublish"
  | "archive"
  | "restore";

export interface CreateContentPayload {
  type: ContentType;
  title: string;
  slug: string;
  excerpt?: string;
  body: Record<string, unknown>;
  categoryId?: string;
  articleDetails?: {
    contentGoal?: string;
    targetAudience?: string;
    keyTakeaway?: string;
  };
  newsDetails?: {
    eventDate?: string;
    sourceSummary?: string;
    practicalImpact?: string;
  };
}

export type UpdateContentPayload = Partial<
  Omit<CreateContentPayload, "type" | "categoryId">
> & {
  categoryId?: string | null;
};
