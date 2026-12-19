export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
  permissions: string[];
}

export interface AuthenticatedSession {
  id: string;
  userId: string;
  expiresAt: Date;
}

export interface AuthenticatedRequest {
  headers: {
    cookie?: string;
    origin?: string;
    'user-agent'?: string;
    'x-csrf-token'?: string;
  };
  method: string;
  ip?: string;
  user?: AuthenticatedUser;
  session?: AuthenticatedSession;
}
