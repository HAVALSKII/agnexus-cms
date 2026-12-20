import { defineStore } from "pinia";
import { ref, computed } from "vue";

import { authService } from "../services/auth.service";
import { setCsrfToken } from "../services/api";
import type { AuthUser } from "../types/auth";

export const useAuthStore = defineStore("auth", () => {
  const user = ref<AuthUser | null>(null);
  const expiresAt = ref<string | null>(null);
  const initialized = ref(false);
  const loading = ref(false);

  const isAuthenticated = computed(() => user.value !== null);

  async function login(email: string, password: string): Promise<void> {
    loading.value = true;

    try {
      const result = await authService.login({ email, password });

      await authService.refreshCsrfToken();

      user.value = result.user;
      expiresAt.value = result.expiresAt;
    } finally {
      loading.value = false;
    }
  }

  async function initialize(): Promise<void> {
    if (initialized.value) {
      return;
    }

    loading.value = true;

    try {
      const result = await authService.getCurrentUser();

      await authService.refreshCsrfToken();

      user.value = result.user;
      expiresAt.value = result.expiresAt;
    } catch {
      user.value = null;
      expiresAt.value = null;
      setCsrfToken(null);
    } finally {
      initialized.value = true;
      loading.value = false;
    }
  }

  async function logout(): Promise<void> {
    loading.value = true;

    try {
      await authService.logout();

      user.value = null;
      expiresAt.value = null;
    } finally {
      loading.value = false;
    }
  }

  function hasPermission(permission: string): boolean {
    return user.value?.permissions.includes(permission) ?? false;
  }

  function hasAnyRole(roles: string[]): boolean {
    return user.value?.roles.some((role) => roles.includes(role)) ?? false;
  }

  return {
    user,
    expiresAt,
    initialized,
    loading,
    isAuthenticated,
    login,
    initialize,
    logout,
    hasPermission,
    hasAnyRole,
  };
});
