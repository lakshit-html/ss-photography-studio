# VowLens Engineering Workspace Guide

VowLens is an installable Windows wedding photography platform built on Next.js 14 (App Router), TypeScript, Prisma (local SQLite `prisma/dev.db` + Vercel PostgreSQL via `scripts/prepare-prisma.cjs`), YuNet + SFace 128D ONNX computer vision (`onnxruntime-node`, `sharp`), Google Drive v3 resumable chunked storage, Firebase Hosting/Firestore rules, and an Electron Windows desktop shell target.

## Hardware & Efficiency Constraints

- **Target workstation**: Windows 11, **8 GB RAM**, **Intel Core i3-1115G4** (2 cores / 4 threads).
- Keep concurrent image/ONNX pipelines bounded (`<= 2`), avoid always-on headless browsers or heavy local LLMs, and prefer lightweight Node/TS verification scripts.
- Note: **Python 3 is not installed** on this workstation; rely on Node.js (`v26.13.1`), npm (`11.20.0`), Git (`2.56.1`), and Markdown skills/references.

## Project-Scoped Skills (`.agents/skills/`)

- `systematic-debugging` — Root-cause debugging, call-stack tracing, and condition-based async waiting (maps to ECC `tdd-workflow` and `verification-loop` for final test/verification gates).
- `frontend-design` — Editorial luxury visual direction and typography discipline.
- `ui-ux-pro-max-checklist` — Python-free WCAG 2.2 AA accessibility, responsive, and pre-delivery UI quality rules.
- `sharp-edges` — Security-critical API, JS/TS, auth, config, and crypto footgun auditing.
- `vowlens-electron-windows` — Secure Electron IPC/preload, Windows Startup/NSIS packaging, and 8 GB RAM budgets.
- `vowlens-cloud-storage-db` — Google Drive resumable chunked sync, Firebase biometric rules, and safe dual Prisma DB handling.
- `vowlens-computer-vision` — YuNet/SFace pipeline maintenance with strict backup-before-migration invariant.

## Specialist Agents (`.agents/agents/`)

1. `vowlens-architect` — System boundaries, ADRs, performance budgets (no destructive DB commands).
2. `vowlens-ui-ux-designer` — Luxury wedding web & desktop UI/UX (no auth/DB/CV edits).
3. `vowlens-cv-engineer` — YuNet/Umeyama/SFace/Sharp tuning (no altering stored embeddings/photos without backup + migration + consent).
4. `vowlens-cloud-engineer` — Google Drive, Firebase, Prisma dual-DB sync (no secret logging/hardcoding or unconfirmed wipes).
5. `vowlens-security-auditor` — Strictly read-only security audits (no file edits or credential modification).
6. `vowlens-qa-engineer` — TDD, `npm test`, Next.js builds, Playwright web/Electron E2E.
7. `vowlens-electron-engineer` — Windows installer, `contextIsolation` IPC, tether daemon, `userData` persistence.

## Standard Verification Commands

- `npm test` — Runs all 11 production & CV benchmark checks (`tests/run-all.cjs`).
- `npm run build` — Verifies Prisma dual-schema generation, TypeScript types, and Next.js production build.
- `npm audit --omit=dev` — Checks production dependencies without requiring Python.

@[Autonomous Orchestration Rule](.agents/rules/vowlens-autonomous-orchestration.md)
