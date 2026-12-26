export interface SystemSetting {
  id: string;
  key: string;
  value: unknown;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateSettingPayload {
  value?: unknown;
  isPublic?: boolean;
}
