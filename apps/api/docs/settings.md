# Settings API

## Overview

The Settings module provides administrative access to system settings.

All endpoints are available under `/api/v1/settings`.

Authentication uses server-side sessions.

Reading settings requires the `settings.read` permission.

Updating settings requires the `settings.manage` permission.

## Endpoints

| Method | Endpoint       | Permission      | Description      |
| ------ | -------------- | --------------- | ---------------- |
| GET    | /settings      | settings.read   | List settings    |
| GET    | /settings/:key | settings.read   | Get a setting    |
| PATCH  | /settings/:key | settings.manage | Update a setting |

## List settings

GET `/api/v1/settings`

Returns all registered settings sorted by key.

## Get a setting

GET `/api/v1/settings/:key`

Returns a setting identified by its key.

Returns `404` if the setting does not exist.

## Update a setting

PATCH `/api/v1/settings/:key`

### Request body

At least one field must be provided.

| Field    | Type    | Required | Description                             |
| -------- | ------- | -------- | --------------------------------------- |
| value    | JSON    | No       | New setting value                       |
| isPublic | boolean | No       | Whether the setting is marked as public |

The `value` field accepts valid JSON values:

- String
- Number
- Boolean
- Object
- Array
- Null

The setting key cannot be changed through this endpoint.

### Example

```json
{
  "value": "AG NEXUS",
  "isPublic": true
}
```

### Response

The response contains:

- `id`
- `key`
- `value`
- `isPublic`
- `createdAt`
- `updatedAt`

Returns `404` if the setting does not exist.

Returns `400` for an empty update payload or an invalid JSON value.

## Audit

Every successful update creates an audit record:

- `action`: `settings.updated`
- `entityType`: `SYSTEM_SETTING`
- `entityId`: setting key
- `changes.fields`: list of changed fields

The audit record does not contain the setting value.

Updating the setting and creating the audit record happen in one database transaction.

## Security

- Session authentication is required.
- CSRF protection is enabled.
- `settings.read` is required to read settings.
- `settings.manage` is required to update settings.
- Setting values are validated as JSON.
- Only registered settings can be updated.
- Setting keys cannot be changed.
- The API does not expose endpoints for creating or deleting settings.
- The `isPublic` flag does not grant anonymous access to this administrative API.

## Public settings

The `isPublic` flag is metadata for future public API functionality.

This module does not expose public settings to unauthenticated clients.

A separate public API must explicitly select settings where `isPublic` is `true`.
