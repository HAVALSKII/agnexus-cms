# Categories Module

## Overview

The Categories Module manages hierarchical categories for articles and news.

Categories are stored in the existing PostgreSQL `categories` table and managed through Prisma.

The module supports:
- Creating categories.
- Retrieving categories.
- Filtering categories by content type.
- Updating categories.
- Deleting categories.
- Nested category hierarchy.
- Audit logging.

## API

Base path: `/api/v1/categories`

All endpoints require an authenticated session and the `categories.manage` permission.

### GET /categories

Returns a list of categories.

Query parameters:

| Parameter | Type | Required | Description |
|---|---|---|---|
| contentType | ARTICLE / NEWS | No | Filter by content type |

Response includes:
- Category information.
- Number of child categories.
- Number of associated content records.

### GET /categories/:id

Returns a category by UUID.

Includes:
- Parent category.
- Child categories.
- Number of associated content records.

### POST /categories

Creates a category.

Request body:

```json
{
  "name": "Technology",
  "slug": "technology",
  "contentType": "ARTICLE",
  "description": "Technology articles",
  "parentId": null
}
```

New categories are created without an associated content record.

### PATCH /categories/:id

Updates an existing category.

Supported fields:
- name
- slug
- contentType
- description
- parentId

Empty update payloads are rejected.

### DELETE /categories/:id

Deletes a category.

Deletion is rejected if the category has child categories.

Content records referencing the deleted category are preserved according to the existing database relation.

## Business Rules

1. A category belongs to either ARTICLE or NEWS.
2. Slugs must be unique within the same content type.
3. Parent and child categories must have the same content type.
4. A category cannot be its own parent.
5. Circular category hierarchies are prohibited.
6. Content type cannot be changed while the category has child categories or active content.
7. A category with child categories cannot be deleted.
8. Database constraint violations are translated into appropriate HTTP errors.

## Security

Required permission:

`categories.manage`

The controller uses:
- SessionAuthGuard
- CsrfGuard
- PermissionsGuard

All write operations require a valid authenticated session and CSRF protection.

## Audit Logging

The following operations are recorded:
- category.created
- category.updated
- category.deleted

Audit records include the actor ID, entity type, entity ID and relevant change information.

## HTTP Errors

| Status | Meaning |
|---|---|
| 400 | Invalid input or invalid category hierarchy |
| 401 | Authentication required |
| 403 | Missing permission or invalid CSRF token |
| 404 | Category not found |
| 409 | Duplicate slug or conflicting category relation |

## Current Limitations

- No category archival functionality.
- No dedicated category sorting field.
- No pagination for category listing.
- Concurrent hierarchy modifications require additional protection before production deployment.

## Testing

Unit tests:
- Category creation.
- Parent validation.
- Content type validation.
- Category listing.
- Category retrieval.
- Category updates.
- Circular hierarchy prevention.
- Deletion restrictions.
- Audit logging.

E2E tests are maintained separately in:

`apps/api/test/categories.e2e-spec.ts`
