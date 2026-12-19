
# Authentication

## Overview

The API uses server-side sessions stored in PostgreSQL.

Authentication endpoints are available under `/api/v1/auth`.

## Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | /auth/login | Authenticate a user |
| POST | /auth/logout | Revoke the current session |
| GET | /auth/me | Get the current user |
| GET | /auth/csrf | Get a CSRF token |

## Session lifecycle

1. The user submits email and password.
2. The backend verifies the password using Argon2id.
3. The backend generates a cryptographically secure random session token.
4. Only the SHA-256 hash of the token is stored in PostgreSQL.
5. The raw token is returned through an HttpOnly cookie.
6. Each authenticated request validates the session against PostgreSQL.
7. Logout revokes the session.

Session lifetime: 12 hours.

## Cookies

Session cookie:

- HttpOnly: true
- Secure: true in production
- SameSite: strict
- Path: /api/v1

CSRF cookie:

- HttpOnly: false
- Secure: true in production
- SameSite: strict
- Path: /api/v1

## CSRF protection

The CSRF token is signed using HMAC-SHA256 and bound to the session ID.

For state-changing authenticated requests, the client must send:

`X-CSRF-Token`

The header token must match the CSRF cookie and have a valid signature.

## Access control

Authentication is handled by SessionAuthGuard.

Authorization is handled by PermissionsGuard.

Permissions are loaded from PostgreSQL through the user's assigned roles.

## Rate limiting

Default limit: 60 requests per minute.

Login limit: 5 requests per minute.

The current throttling storage is in-memory and intended for a single API instance.

## Security requirements

- Never store raw session tokens in PostgreSQL.
- Never log passwords or password hashes.
- Never expose session tokens in API responses.
- Validate the configured admin Origin.
- Use HTTPS in production.
- Keep CSRF_SECRET outside version control.
- Revoke sessions when users are disabled or access is terminated.
