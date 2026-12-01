# VowLens — System Architecture

**Tagline:** *Every moment. Every guest. Found.*  
**Target Desktop Platform:** Windows 10 / Windows 11 (x64), Intel Core i3 (2c/4t+), 8 GB RAM, CPU-only ONNX inference.

---

## 1. Hybrid Product Topology

VowLens is architected as a **three-part hybrid system** engineered to avoid central paid photo storage:

```
┌────────────────────────────────────────────────────────────────────────────┐
│                   VowLens Studio (Windows Desktop App)                     │
│  Electron Shell (main.cjs + sandboxed preload.cjs)                         │
│   ├── Local Next.js Production Server (127.0.0.1:<freePort>)               │
│   ├── Persistent Data Root (%APPDATA%\VowLens Studio\userData)             │
│   │     ├── vowlens.db (SQLite via Prisma)                                 │
│   │     ├── backups/ (DB + face index snapshots)                           │
│   │     ├── logs/ (structured diagnostic logs, secrets redacted)           │
│   │     ├── storage/ & uploads/ (local originals/previews/thumbnails)      │
│   │     └── dpapi-vault (Windows safeStorage encrypted OAuth tokens)       │
│   ├── Camera Folder Watcher (Chokidar polling + 1.5s stability guard)      │
│   └── Local AI Pipeline (Sharp <= 2048px + YuNet + Umeyama + SFace 128D)   │
└───────────────┬────────────────────────────────────────┬───────────────────┘
                │ Google Drive OAuth2 (drive.file)       │ Metadata / Index Sync
                ▼ (2 MiB resumable chunks)               ▼ (Optional Cloud Web)
┌───────────────────────────────┐        ┌───────────────────────────────────┐
│   Studio-Owned Google Drive   │        │   VowLens Cloud Web / Guest UI    │
│ VowLens/<Studio>/Events/<Evt>/│        │  (Vercel / Render / Cloud Run or  │
│  ├── Originals/ (private)     │◄───────│   Venue Wi-Fi / Tunnel when PC    │
│  ├── Previews/  (watermarked) │Stream  │   is running locally)             │
│  ├── Thumbnails/ (600px)      │via API │  - QR Landing & Privacy Notice    │
│  └── Metadata/                │        │  - In-Memory Selfie Search        │
└───────────────────────────────┘        │  - Event-Scoped Photo Retrieval   │
                                         └───────────────────────────────────┘
```

---

## 2. Desktop Architecture (Electron + Next.js Standalone)

1. **Process Boundaries**:
   - `electron/main.cjs`: Single-instance lock (`app.requestSingleInstanceLock()`), lightweight splash screen, persistent window geometry (`userData/window-state.json`), lifecycle & graceful shutdown of the embedded Next.js server and camera watcher.
   - `electron/preload.cjs`: Strictly uses `contextBridge.exposeInMainWorld('vowlensDesktop', ...)` with explicit allowlisted IPC channels (`app:info`, `window:*`, `dialog:select-folder`, `diagnostics:export`, `secrets:encrypt/decrypt`, `shell:open-external`).
   - `BrowserWindow` security defaults: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, external navigation blocked except validated `https:` URLs opened via OS shell.
2. **Writable Runtime Storage (`userData`)**:
   - Packaged Windows installers install application code to read-only `C:\Program Files\VowLens Studio\`.
   - All mutable runtime artifacts (`prisma/dev.db` copied on first run to `userData/data/vowlens.db`, local storage, logs, queues, backups, and DPAPI-encrypted credentials) reside in `app.getPath('userData')` via `VOWLENS_DATA_DIR`, `DATABASE_URL`, `STORAGE_PUBLIC_DIR`, and `STORAGE_PRIVATE_DIR`.
3. **8 GB RAM / Intel Core i3 Performance Budget**:
   - No background headless Chromium/Playwright processes.
   - Single Next.js server instance + single shared ONNX runtime singleton pair (`yunetSession`, `sfaceSession`).
   - Processing queue concurrency bounded to `1` by default (max `2`), with Sharp analysis resizing capped at `2048px` before extracting raw RGB pixels (~8 MB vs ~70 MB on 24 MP DSLR originals).

---

## 3. Multi-Studio Data Model & Tenant Isolation

All business records are scoped by `studioId`:
- `Studio`: Studio identity, profile, branding logo, concurrency/threshold defaults, onboarding status.
- `AdminUser`: Studio user accounts (bcrypt password hashes, role `OWNER | EDITOR`, scoped to `studioId`).
- `License`: Manual/offline Ed25519-signed license records (`TRIAL | STANDARD | LIFETIME | REVOKED`).
- `GoogleDriveConnection`: Per-studio OAuth2 connection (`drive.file`), AES-256-GCM encrypted refresh token, account metadata, storage quota snapshot.
- `StorageConfiguration`: Per-studio local paths, Drive sync toggles, EXIF preservation, preview/thumbnail dimensions.
- `StudioSettings`: Monitored camera folder, stability delay, CV threshold, notification flags, backup folder.
- `Event`: Wedding/event metadata, `eventType`, `status` (`SETUP | IMPORTING | PROCESSING | ACTIVE | COMPLETED | ARCHIVED`), `driveFolderId`, `studioId`.
- `GuestAccessConfiguration`: Per-event `privacyMode` (`SEARCH_ONLY | EVENT_GALLERY`), `allowMatchDownloads`, `allowOriginalDownloads`, `allowEventWideBrowse`, `requirePrivacyConsent`, `maxSearchesPerHour`, `expiresAt`, `accessPaused`.
- `Photo` & `FaceEmbedding`: Strictly tied to `eventId` and `studioId` with `indexVersion`.
- `ProcessingJob` & `UploadJob`: Persistent queue records supporting pause/resume/cancel/retry.
- `AuditLog`: Security and operational audit trail per studio (zero secrets or raw selfies logged).

Server-side authorization reads `studioId` exclusively from the verified `vowlens_session` HS256 JWT HttpOnly cookie (never from client request bodies or query parameters).

---

## 4. Local AI Face Recognition Pipeline (`src/lib/face-recognition.ts`)

1. **Orientation & Memory Bounding**: `sharp(imageBuffer).rotate()` normalizes EXIF orientation; if the rotated dimensions exceed `2048px`, an analysis buffer scaled to `<= 2048px` is used for detection and 112x112 alignment while original archival bytes stay untouched.
2. **Detection (`models/face_detection_yunet.onnx`)**: `640x640` letterbox resize (`127, 127, 127` padding) preserves aspect ratio; multi-stride decoding (`8, 16, 32`) + IoU NMS (`0.40`).
3. **Alignment & Embedding (`models/face_recognition_sface.onnx`)**: 2D Umeyama similarity transform maps 5 landmarks (right eye, left eye, nose, right mouth, left mouth) to `112x112` canonical BGR affine warp, producing L2-normalized 128D embeddings.
4. **Calibrated Threshold**: `0.42` default (`HIGH >= 0.55`, `MEDIUM >= 0.42`, `LOW >= 0.36`). Server ignores untrusted guest threshold overrides.

---

## 5. Studio-Owned Google Drive & Controlled Photo Retrieval

- **OAuth Scope**: `https://www.googleapis.com/auth/drive.file` (accesses only VowLens-created folders/files).
- **Drive Hierarchy**: `VowLens / <Studio Name> / Events / <Event Title> / (Originals | Previews | Thumbnails | Metadata)`.
- **Originals Protection**: Originals are never made public. Large files (`> 3.2 MB`) upload directly in `2 MiB` (`2,097,152` bytes, exact multiple of `256 KiB`) resumable chunks using a single-file `uploadUrl`, never exposing studio OAuth tokens.
- **Controlled Guest Retrieval**:
  - `POST /api/face/match` processes the guest selfie purely in memory (`<= 5 MB`), matches only against `FaceEmbedding` rows for `(eventId, studioId)`, and sets a signed HttpOnly `vowlens_guest_session` cookie containing the matched `photoIds` for that `eventId`.
  - `GET /api/photos/gdrive/[fileId]` and `GET /api/photos/original` look up the `Photo` row in Prisma by exact `fileId`/filename and `eventId`, validate studio admin session OR valid guest session (for matched photos or explicitly enabled `allowEventWideBrowse`), enforce `allowMatchDownloads` / `allowOriginalDownloads` / expiration / pause flags, and stream bytes server-side without revealing tokens or unverified Drive IDs.

---

## 6. Cloud Dependency & Online/Offline Behavior

- **Offline Capable**: Studio setup, license validation, camera folder watching, Sharp preview/thumbnail/watermark generation, YuNet + SFace face detection/embedding, local SQLite indexing, and local Wi-Fi LAN guest access work completely offline.
- **When Internet / PC Online Is Required**:
  - Uploading photos to the studio's Google Drive requires internet access on the studio PC.
  - **Guest Search**:
    - *Local PC / Venue Wi-Fi or Tunnel Mode*: Guests hit the studio PC's local Next.js server; the studio PC must remain powered on and connected to the venue LAN or Cloudflare Tunnel.
    - *Cloud Hosted Mode (Vercel / Render / Cloud Run + PostgreSQL/Firestore)*: Once photos (or previews + embeddings + Drive IDs) are synced to the cloud database and Drive, guests can scan QR codes and search even when the studio Windows PC is turned off.

---

## 7. Licensing Architecture

- Uses asymmetric **Ed25519** signatures via Node's built-in `crypto` module.
- Vendor keeps the Ed25519 private key offline (`scripts/issue-license.cjs`) to issue signed `VL1.<payload>.<signature>` keys (`TRIAL`, `STANDARD`, `LIFETIME`).
- Application bundles only the Ed25519 public key to verify license authenticity, version eligibility, expiry, and grace period completely offline without monthly SaaS subscriptions or payment gateways.
