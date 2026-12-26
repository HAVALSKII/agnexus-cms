# Roles API

## Overview

The Roles module provides role and permission management.

All endpoints are available under `/api/v1/roles`.

Authentication uses server-side sessions.
Authorization is enforced by backend permission guards.

All endpoints require the `roles.manage` permission.

According to the current RBAC configuration, this permission is
assigned only to the SUPER_ADMIN role.

## System roles

The following roles are reserved:

- SUPER_ADMIN
- ADMIN
- EDITOR

System roles cannot be deleted or renamed.

The permissions assigned to SUPER_ADMIN cannot be changed.

Descriptions of system roles can be updated.

The slug of a role is immutable after creation.

## Endpoints

| Method | Endpoint               | Description                     |
| ------ | ---------------------- | ------------------------------- |
| GET    | /roles                 | List roles                      |
| GET    | /roles/permissions     | List available permissions      |
| GET    | /roles/:id             | Get role details                |
| POST   | /roles                 | Create a custom role            |
| PATCH  | /roles/:id             | Update role name or description |
| PATCH  | /roles/:id/permissions | Replace role permissions        |
| DELETE | /roles/:id             | Delete a custom role            |

## List roles

GET `/api/v1/roles`

Returns roles with their permissions and the number of assigned users.

## List permissions

GET `/api/v1/roles/permissions`

Returns the permission catalog and the number of roles using each permission.

## Get role

GET `/api/v1/roles/:id`

The ID must be a UUID.

Returns role information, assigned permissions and the number of assigned users.

## Create role

POST `/api/v1/roles`

Request:

\`\`\`json
{
"name": "Content Manager",
"slug": "CONTENT_MANAGER",
"description": "Manages content operations",
"permissionIds": []
}
\`\`\`

Rules:

- `name` must contain 2–100 characters.
- `slug` must contain uppercase letters, digits and underscores.
- System role slugs are reserved.
- `description` is optional.
- `permissionIds` is optional.
- Every permission ID must exist.
- Duplicate permission IDs are normalized.

Role creation and permission assignment are performed in one transaction.

## Update role

PATCH `/api/v1/roles/:id`

Request:

\`\`\`json
{
"name": "Senior Content Manager",
"description": "Updated description"
}
\`\`\`

Only `name` and `description` can be updated.

System role names cannot be changed.
System role descriptions can be changed.

An empty update payload is rejected.

## Update role permissions

PATCH `/api/v1/roles/:id/permissions`

Request:

\`\`\`json
{
"permissionIds": [
"00000000-0000-4000-8000-000000000001"
]
}
\`\`\`

The operation replaces the complete permission set.

An empty array removes all permissions from the selected role.

Every permission ID must exist.

The SUPER_ADMIN permission set is immutable.

## Delete role

DELETE `/api/v1/roles/:id`

A role can be deleted only when:

- It is not a system role.
- It is not assigned to any user.

The role assignment check and deletion are performed in a transaction.

## Audit log

The following actions are recorded:

- `role.created`
- `role.updated`
- `role.permissions.updated`
- `role.deleted`

Audit records include the actor, entity, changes, IP address and User-Agent.
