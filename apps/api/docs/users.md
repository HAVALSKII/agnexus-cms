# Users API

## Overview

The Users module provides administrative user management.

All endpoints are available under `/api/v1/users`.

Authentication uses server-side sessions.
Authorization is enforced by backend permission guards.

## Permissions

| Permission | Description |
|---|---|
| users.read | Read user records |
| users.manage | Create and update users, roles and status |

Assigning the SUPER_ADMIN role requires the actor to be an active SUPER_ADMIN.

Managing existing SUPER_ADMIN accounts also requires an active SUPER_ADMIN role.

## Endpoints

| Method | Endpoint | Permission | Description |
|---|---|---|---|
| GET | /users | users.read | List users |
| GET | /users/:id | users.read | Get user |
| POST | /users | users.manage | Create user |
| PATCH | /users/:id | users.manage | Update user |
| PATCH | /users/:id/roles | users.manage | Replace user roles |
| PATCH | /users/:id/status | users.manage | Activate or deactivate user |

## List users

GET `/api/v1/users`

Query parameters:

| Parameter | Type | Default | Description |
|---|---|---|---|
| page | number | 1 | Page number |
| limit | number | 20 | Results per page, maximum 100 |
| search | string | — | Search by email or display name |
| isActive | boolean | — | Filter by account status |

The response contains:

- `items` — user records.
- `pagination.page` — current page.
- `pagination.limit` — page size.
- `pagination.total` — total matching records.
- `pagination.totalPages` — number of pages.

## Get user

GET `/api/v1/users/:id`

The ID must be a UUID.

Password hashes and credentials are never included in responses.

## Create user

POST `/api/v1/users`

Request:

```json
{
  "email": "editor@example.com",
  "displayName": "Content Editor",
  "password": "StrongPassword123!",
  "roleIds": []
}
