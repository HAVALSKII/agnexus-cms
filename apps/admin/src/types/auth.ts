export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
  permissions: string[];
}

export interface AuthResponse {
  user: AuthUser;
  expiresAt: string;
}

export interface CsrfResponse {
  csrfToken: string;
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error?: string;
}
