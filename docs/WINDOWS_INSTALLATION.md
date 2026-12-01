# VowLens Windows Installation Guide

## System Requirements

- **OS**: Windows 10 (64-bit) or Windows 11 (64-bit)
- **Processor**: Intel Core i3 (or equivalent dual-core x64 CPU) or higher
- **Memory**: 8 GB RAM minimum recommended
- **Graphics**: Integrated graphics (no dedicated GPU required)
- **Disk Space**: ~1.5 GB for application binaries + disk cache for wedding photos

## Installing VowLens Studio

1. Download or copy **`VowLens Setup 1.0.0.exe`**.
2. Double-click the installer. If Windows SmartScreen prompts for an unsigned/new publisher binary, click **More info -> Run anyway** after verifying the SHA-256 checksum from your vendor release.
3. Choose an installation folder (defaults to per-user `%LOCALAPPDATA%\Programs\VowLens Studio`, requiring no administrator elevation).
4. Keep **Create Desktop Shortcut** and **Start Menu Shortcut** checked.
5. Launch **VowLens Studio**.

## Where Your Studio Data Lives

VowLens separates program files from studio data so upgrades and uninstalls never erase your weddings:

- **Program Binaries**: `%LOCALAPPDATA%\Programs\VowLens Studio`
- **Studio Data Root (`%APPDATA%\VowLens Studio`)**:
  - `prisma/vowlens.db` — SQLite events, photo records, and face embeddings
  - `storage/events/` — Private original photo vault
  - `public/uploads/` — Thumbnails & previews
  - `backups/` — SHA-256 verified JSON snapshots
  - `logs/` — Redacted diagnostic logs
  - `runtime-secrets.json` — Local instance cryptographic secrets

## Upgrading Safely

1. Open **Settings -> Backups** and click **Create Verified Backup**.
2. Pause any active Camera Watch folder under **Camera Watch**.
3. Run the newer `VowLens Setup` installer. Your database, photos, and tokens in `%APPDATA%\VowLens Studio` remain intact.
