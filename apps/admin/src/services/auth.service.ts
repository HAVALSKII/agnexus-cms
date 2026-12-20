import { apiRequest, setCsrfToken } from "./api";

import type { AuthResponse, CsrfResponse } from "../types/auth";

export interface LoginCredentials {
  email: string;
  password: string;
}

export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    setCsrfToken(null);

    return apiRequest<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
  },

  getCurrentUser(): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/auth/me");
  },

  async refreshCsrfToken(): Promise<CsrfResponse> {
    const result = await apiRequest<CsrfResponse>("/auth/csrf");

    setCsrfToken(result.csrfToken);

    return result;
  },

  async logout(): Promise<{ message: string }> {
    const result = await apiRequest<{ message: string }>("/auth/logout", {
      method: "POST",
      csrf: true,
    });

    setCsrfToken(null);

    return result;
  },
};
