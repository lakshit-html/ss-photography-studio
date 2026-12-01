# Deploying VowLens Studio 24/7 Live Web App (₹0 Free Tier Guide)

To keep wedding galleries and selfie face search available **24/7 from anywhere** (even when your Windows laptop is turned off), run the VowLens web server in the cloud paired with a free PostgreSQL database and Studio Google Drive storage.

## 100% Free Stack Overview

1. **Free Database (`DATABASE_URL`)**: Create a free PostgreSQL project on **Neon** (`neon.tech`) or **Supabase** (`supabase.com`) and copy the PostgreSQL `postgres://...` connection string.
2. **Free 24/7 Container Host**:
   - **Option A — Render (`render.yaml` included)**:
     Push your clean repo (`source/` from `VowLens-Share-Bundle.zip`) to GitHub → New **Blueprint** on Render → select `render.yaml` → paste `DATABASE_URL` and `PRODUCTION_PUBLIC_DOMAIN` (`https://your-app.onrender.com`).
     *(Render Free tier includes 512 MB RAM and sleeps after 15 minutes of inactivity, taking ~30–50s on first guest wake-up.)*
   - **Option B — Docker Host (Hugging Face Docker Space / Koyeb / Fly / VPS)**:
     Use the included `Dockerfile` (`PORT=3000` or platform port), set `DATABASE_URL`, `ADMIN_JWT_SECRET` (32+ random hex), `VOWLENS_TOKEN_KEY` (32+ random hex), `PRODUCTION_PUBLIC_DOMAIN`, and `STORAGE_PROVIDER=gdrive`.
3. **Photo Storage (`0` Central Server Disk Cost)**:
   - Connect Google Drive under **Storage & Drive** using a Google Cloud **Web application** OAuth client with authorized redirect URI: `https://<your-live-domain>/api/drive/callback`.
   - Photos are stored inside each studio's own Google Drive and metadata stays safely in PostgreSQL across container restarts.
