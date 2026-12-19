import {
  generateSessionToken,
  hashSessionToken,
  generateCsrfToken,
  verifyCsrfToken,
  parseCookies,
} from './auth.utils';

describe('Auth utils', () => {
  const secret = 'test-secret-with-at-least-32-bytes-long';

  describe('generateSessionToken', () => {
    it('should generate a unique 32-byte base64url token', () => {
      const first = generateSessionToken();
      const second = generateSessionToken();

      expect(first).not.toBe(second);
      expect(Buffer.from(first, 'base64url')).toHaveLength(32);
    });
  });

  describe('hashSessionToken', () => {
    it('should return a SHA-256 hash', () => {
      const token = generateSessionToken();

      const firstHash = hashSessionToken(token);
      const secondHash = hashSessionToken(token);

      expect(firstHash).toBe(secondHash);
      expect(firstHash).toMatch(/^[a-f0-9]{64}$/);
      expect(firstHash).not.toBe(token);
    });
  });

  describe('CSRF token', () => {
    it('should generate a valid token for the session', () => {
      const sessionId = 'session-123';

      const token = generateCsrfToken(sessionId, secret);

      expect(verifyCsrfToken(token, sessionId, secret)).toBe(true);
    });

    it('should reject a token for another session', () => {
      const token = generateCsrfToken('session-123', secret);

      expect(verifyCsrfToken(token, 'session-456', secret)).toBe(false);
    });

    it('should reject a token signed with another secret', () => {
      const token = generateCsrfToken(sessionId(), secret);

      expect(
        verifyCsrfToken(
          token,
          sessionId(),
          'another-secret-with-at-least-32-bytes',
        ),
      ).toBe(false);
    });

    it('should reject malformed tokens', () => {
      expect(verifyCsrfToken('invalid-token', 'session-123', secret)).toBe(
        false,
      );
    });
  });

  describe('parseCookies', () => {
    it('should parse multiple cookies', () => {
      expect(parseCookies('first=one; second=two; third=three')).toEqual({
        first: 'one',
        second: 'two',
        third: 'three',
      });
    });

    it('should decode cookie values', () => {
      expect(parseCookies('name=John%20Doe')).toEqual({
        name: 'John Doe',
      });
    });

    it('should return an empty object for an empty header', () => {
      expect(parseCookies()).toEqual({});
    });

    it('should ignore malformed cookie fragments', () => {
      expect(parseCookies('invalid; valid=value')).toEqual({
        valid: 'value',
      });
    });
  });
});

function sessionId(): string {
  return 'session-123';
}
