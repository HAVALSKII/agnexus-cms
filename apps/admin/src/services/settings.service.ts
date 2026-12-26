import { apiRequest } from "./api";

import type { SystemSetting, UpdateSettingPayload } from "../types/settings";

export const settingsService = {
  getAll(): Promise<SystemSetting[]> {
    return apiRequest<SystemSetting[]>("/settings");
  },

  getOne(key: string): Promise<SystemSetting> {
    return apiRequest<SystemSetting>(`/settings/${encodeURIComponent(key)}`);
  },

  update(key: string, payload: UpdateSettingPayload): Promise<SystemSetting> {
    return apiRequest<SystemSetting>(`/settings/${encodeURIComponent(key)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
      csrf: true,
    });
  },
};
