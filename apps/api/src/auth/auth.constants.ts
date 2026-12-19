export const SESSION_COOKIE_NAME = 'agnexus_cms_session';
export const CSRF_COOKIE_NAME = 'agnexus_cms_csrf';

export const SESSION_TTL_HOURS = Number(process.env.SESSION_TTL_HOURS ?? 12);

export const SESSION_TTL_MS = SESSION_TTL_HOURS * 60 * 60 * 1000;

export const AUTH_ERROR_MESSAGE = 'Invalid email or password';
