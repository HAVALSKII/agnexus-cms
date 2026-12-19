import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateCsrfToken(sessionId: string, secret: string): string {
  const nonce = randomBytes(32).toString('base64url');

  const signature = createHmac('sha256', secret)
    .update(`${sessionId}.${nonce}`)
    .digest('base64url');

  return `${nonce}.${signature}`;
}

export function verifyCsrfToken(
  token: string,
  sessionId: string,
  secret: string,
): boolean {
  const parts = token.split('.');

  if (parts.length !== 2) {
    return false;
  }

  const [nonce, providedSignature] = parts;

  if (!nonce || !providedSignature) {
    return false;
  }

  const expectedSignature = createHmac('sha256', secret)
    .update(`${sessionId}.${nonce}`)
    .digest('base64url');

  const providedBuffer = Buffer.from(providedSignature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }

  return cookieHeader
    .split(';')
    .reduce<Record<string, string>>((cookies, cookie) => {
      const separatorIndex = cookie.indexOf('=');

      if (separatorIndex === -1) {
        return cookies;
      }

      const name = cookie.slice(0, separatorIndex).trim();
      const value = cookie.slice(separatorIndex + 1).trim();

      if (name) {
        cookies[name] = decodeURIComponent(value);
      }

      return cookies;
    }, {});
}
