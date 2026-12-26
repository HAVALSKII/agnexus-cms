# Audit API

## Overview

The Audit module provides read-only access to the administrative audit log.

All endpoints are available under `/api/v1/audit`.

Authentication uses server-side sessions.

Access requires the `audit.read` permission.

## Endpoints

| Method | Endpoint | Permission | Description        |
| ------ | -------- | ---------- | ------------------ |
| GET    | /audit   | audit.read | List audit records |

## List audit records

GET `/api/v1/audit`

### Query parameters

| Parameter  | Type     | Default | Description                   |
| ---------- | -------- | ------- | ----------------------------- |
| page       | number   | 1       | Page number                   |
| limit      | number   | 20      | Results per page, maximum 100 |
| actorId    | UUID     | —       | Filter by actor               |
| action     | string   | —       | Filter by action              |
| entityType | string   | —       | Filter by entity type         |
| entityId   | string   | —       | Filter by entity ID           |
| dateFrom   | ISO date | —       | Inclusive start date          |
| dateTo     | ISO date | —       | Inclusive end date            |

### Response

The response contains:

- `items` — audit records.
- `pagination.page` — current page.
- `pagination.limit` — page size.
- `pagination.total` — total matching records.
- `pagination.totalPages` — number of pages.

Each record contains:

- `id`
- `actorId`
- `action`
- `entityType`
- `entityId`
- `changes`
- `ipAddress`
- `userAgent`
- `createdAt`
- `actor` — public actor information (`id`, `email`, `displayName`).

If the actor has been deleted, `actor` is null.

Records are sorted by `createdAt` descending, then `id` descending.

The `dateFrom` and `dateTo` filters are inclusive.

The API does not expose endpoints for creating, updating or deleting audit records.

## Security

- Session authentication is required.
- CSRF protection is enabled.
- The `audit.read` permission is required.
- Audit records are read-only through this module.
- Password hashes and session tokens are not returned.
