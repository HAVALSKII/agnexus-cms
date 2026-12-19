export const MEDIA_MAX_FILE_SIZE = 10 * 1024 * 1024;

export const MEDIA_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const MEDIA_STORAGE_DIRECTORY =
  process.env.MEDIA_STORAGE_PATH ?? 'storage/media';

export const MEDIA_AUDIT_ACTIONS = {
  UPLOADED: 'media.uploaded',
  UPDATED: 'media.updated',
  DELETED: 'media.deleted',
} as const;

export const MEDIA_AUDIT_ENTITY = 'MEDIA';

export const MEDIA_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};
