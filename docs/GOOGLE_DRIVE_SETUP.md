# Studio-Owned Google Drive Setup & 1-Click OAuth Architecture

VowLens connects directly to **each photography studio's own Google Drive** using OAuth 2.0 + **PKCE (RFC 7636)** and the least-privilege `https://www.googleapis.com/auth/drive.file` scope (plus `userinfo.email` to display the linked account).

---

## How Photographers Get 1-Click "Sign in with Google" (No Token Generation Needed!)

Your studio clients should **never** have to open Google Cloud Console or copy refresh tokens manually.
VowLens already supports **1-Click System-Browser OAuth with PKCE**:

1. **You (the software publisher) register ONE Google Cloud OAuth App for VowLens:**
   - Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → OAuth consent screen** → configure **VowLens Studio**, add scopes `drive.file` and `userinfo.email`, and submit for Google OAuth verification when publishing broadly.
   - Under **Credentials → Create Credentials → OAuth Client ID**, select **Desktop app** (recommended for packaged Windows installers because Google officially permits loopback redirects `http://127.0.0.1:<port>/api/drive/callback` on any port with PKCE) — or configure a **Web application** client pointing to `http://127.0.0.1:3000/api/drive/callback` / `http://localhost:3000/api/drive/callback`.
2. **Ship the Client ID via `VOWLENS_GDRIVE_CLIENT_ID` (or `GDRIVE_CLIENT_ID`)** in your release build environment (or let a small hosted OAuth broker exchange tokens server-side).
3. **What the photographer sees in VowLens Studio:**
   - Click **Sign in with Google & Connect Drive** in Onboarding or **Storage & Drive**.
   - VowLens opens their default browser (Chrome/Edge — avoiding Google's `disallowed_useragent` block on embedded Electron views).
   - They sign into their Google account and click **Allow**.
   - VowLens automatically captures the loopback callback, saves an AES-256-GCM encrypted refresh token locally in `%APPDATA%\VowLens Studio`, and updates the dashboard automatically.

---

## Alternative 1: Hosted OAuth Broker (Keep Client Secret Off Customer PCs)

If you use a **Web application** OAuth client and want to keep `CLIENT_SECRET` strictly off customer Windows machines, host a tiny stateless callback endpoint (for example on a free-tier Cloudflare Worker or Vercel route) and publish only your broker/client flow without embedding any Web secret inside the desktop `.exe`.

## Alternative 2: Google Drive for Desktop Sync Folder (Zero OAuth Setup)

If a studio prefers **zero OAuth screens** (or is waiting for Google OAuth verification):
1. Install Google's official **Google Drive for Desktop** app on Windows (`G:\My Drive`).
2. Switch **Settings → Storage → Primary Storage Mode** to **Local Windows Storage**.
3. Keep or sync the studio's event backups directly into a synced folder such as `G:\My Drive\VowLens`.

---

## Folder Structure Created in Studio Google Drive

```text
VowLens/
  └── <Studio Name>/
      └── Events/
          └── <Event Slug>/
              ├── Originals/
              ├── Previews/
              ├── Thumbnails/
              └── Metadata/
```

## Free-Tier Limits & Operational Notes

- **15 GB Consumer Limit**: Free `@gmail.com` accounts share 15 GB across Drive, Gmail, and Google Photos. Full-resolution wedding archives require Google Workspace or additional storage purchased by the studio.
- **OAuth Testing Mode**: Before Google approves your OAuth consent screen ("In production"), only explicitly listed Test Users (max 100) can sign in and refresh tokens expire after 7 days.
- **Rate Limits**: VowLens uploads sequentially in 2 MiB resumable chunks with exponential backoff.
