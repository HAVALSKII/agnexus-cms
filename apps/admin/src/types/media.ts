export interface MediaItem {
  id: string;
  originalName: string;
  storageProvider: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  altText: string | null;
  uploadedBy: string;
  createdAt: string;
  deletedAt: string | null;
}

export interface MediaListResponse {
  items: MediaItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface MediaQuery {
  page?: number;
  limit?: number;
  search?: string;
}

export interface UpdateMediaPayload {
  altText: string | null;
}
