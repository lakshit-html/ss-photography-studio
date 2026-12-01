# VowLens Studio

**Every moment. Every guest. Found.**

VowLens is an installable Windows wedding photography management and local AI facial-discovery platform built for independent photographers and studios.

## Key Capabilities

- **Windows Desktop Studio (`VowLens Studio`)**: Electron desktop shell bundling the local studio engine, splash screen, window state persistence, secure IPC preload bridge, and `VowLens Setup` NSIS installer.
- **Local CPU AI Face Recognition**: YuNet face detection, 5-point Umeyama alignment, and SFace 128D ONNX descriptors running on CPU without GPU requirements (tuned for Windows 10/11 laptops with Intel Core i3+ and 8 GB RAM).
- **Studio-Owned Google Drive Storage**: OAuth 2.0 `drive.file` integration with AES-256-GCM encrypted refresh tokens and 2 MiB resumable chunked uploads directly into your own Google Drive.
- **Camera & Tether Watch**: Automated hot-folder monitoring for tethered shoots (Nikon NX Tether, digiCamControl, Lightroom) and SD card batch imports with SHA-256 deduplication.
- **Mobile Guest QR Discovery**: Responsive mobile-first guest gallery where wedding attendees scan an event QR card, accept the privacy notice, take/upload a selfie, and download their matched photographs.
- **Offline Ed25519 Licensing & Verified Backups**: One-time manual license keys verified offline plus SHA-256 verified metadata backup/restore snapshots.

## Quick Development Commands

```bash
npm install
npm run db:push
npm run dev
```

## Build Windows Installer

```bash
npm run desktop:build
```

Outputs `dist-electron/VowLens Setup 1.0.0.exe` and `dist-electron/win-unpacked/VowLens.exe`.

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Windows Installation Guide](docs/WINDOWS_INSTALLATION.md)
- [Google Drive Setup & Quotas](docs/GOOGLE_DRIVE_SETUP.md)
- [License System](docs/LICENSE_SYSTEM.md)
- [Biometric Privacy Policy & Deletion](docs/PRIVACY.md)
- [Security Model](docs/SECURITY.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

## Cost & Free-Tier Transparency

VowLens does **not** require a central cloud storage bucket or mandatory monthly SaaS subscription. However:
- Personal Google accounts include 15 GB shared Drive storage; large wedding archives require Google Workspace or paid Drive capacity owned by the studio.
- Unverified Google OAuth apps in Testing mode restrict sign-ins to explicitly listed test users (up to 100).
- Remote guest access away from venue Wi-Fi requires either HTTPS tunneling (e.g., Cloudflare Tunnel) or hosted metadata/guest delivery.
