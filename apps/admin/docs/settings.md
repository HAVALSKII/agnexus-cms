# Admin Settings UI

## Overview

The Settings page provides an administrative interface for viewing and
updating registered system settings.

The page uses the backend Settings API.

## Permissions

- `settings.read` — access to the settings page and read settings.
- `settings.manage` — edit setting values and public metadata.

Frontend permission checks control the user experience only.
The backend remains responsible for authorization.

## API

The page uses:

- `GET /api/v1/settings`
- `GET /api/v1/settings/:key`
- `PATCH /api/v1/settings/:key`

All requests use the shared API client.

PATCH requests include CSRF protection.

## Setting editors

Known settings use human-readable labels and descriptions.

- `site.name` — text input.
- `site.default_locale` — text input.
- `content.default_reading_speed` — positive integer input, words per minute.
- `media.max_upload_size_mb` — positive integer input, megabytes.

Unknown settings use the generic JSON editor.

The JSON editor supports:

- String
- Number
- Boolean
- Object
- Array
- Null

Known numeric settings are validated as positive integers in the UI.
The backend remains responsible for validating and persisting JSON values.

## Technical information

The technical setting key is available in an expandable section.
Database record IDs are not displayed in the regular interface.

## Updates

Only changed fields are included in PATCH requests.

For example, changing only `isPublic` sends:

```json
{
  "isPublic": true
}
```

Changing only the value sends:

```json
{
  "value": null
}
```

The latter represents an explicit JSON null value.

## Public metadata

The `isPublic` property is metadata for future public API functionality.

Changing this flag does not expose a setting to unauthenticated users.

## Security

- Session-based authentication.
- CSRF protection for updates.
- Backend permission checks.
- No creation or deletion of settings from the UI.
- No client-side storage of setting values.
