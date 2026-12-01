# VowLens Security Architecture

## Multi-Studio Isolation

- Every admin API route enforces authenticated HMAC/JWT studio sessions (`vowlens_admin_session`) or hashed studio camera ingest keys (`ingestApiKeyHash`).
- All event, photo, face embedding, processing job, backup, and Google Drive queries filter by `studioId`.

## Electron Desktop Hardening

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
- `preload.cjs` exposes a strictly typed `window.vowlensDesktop` API with zero raw filesystem or shell execution primitives.
- Navigation (`will-navigate`) is restricted to the local `127.0.0.1` server origin and `https://accounts.google.com/` for OAuth.
- External links open through `shell.openExternal` only after `^https?://` scheme validation.

## Storage & Path Safety

- All local file reads/writes validate identifiers and use `resolveContainedPath` to block `..` traversal.
- Google Drive proxy streaming (`/api/photos/gdrive/[fileId]`) validates `fileId` format, enforces studio/guest session authorization against matching DB photo records, and prevents arbitrary Drive file ID probing (IDOR).
- Secrets (`encryptedRefreshToken`, `encryptedClientSecret`, `vowlens_drive_oauth`) are encrypted at rest with AES-256-GCM.
