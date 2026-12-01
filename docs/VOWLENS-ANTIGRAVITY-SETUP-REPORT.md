# VowLens — Google Antigravity Engineering Environment Report

**Generated:** 2026-12-01  
**Workspace:** `c:\Users\Suresh\Desktop\FaceReco`  
**Target Workstation:** Windows 11 Home Single Language (`10.0.26300`, 64-bit) • Intel Core i3-1115G4 (2 cores / 4 threads) • 8 GB RAM (`7.7 GiB` usable)

---

## 1. Existing Setup Audit Summary

| Component | Status Before Setup | Action Taken |
| --- | --- | --- |
| **Node.js / npm / Git** | `node v26.13.1`, `npm 11.20.0`, `git 2.56.1.windows.1` | Preserved (ready & verified) |
| **Python** | **Not installed** (only Windows Store alias stub present) | Avoided Python-dependent tools/scripts |
| **Browsers** | Google Chrome & Microsoft Edge already installed; Antigravity built-in `browser` subagent active | Preserved (no duplicate Playwright Chromium download) |
| **ECC Universal** | `ecc-universal@2.2.3` installed globally (`C:\Users\Suresh\.agents\`: 50 active skills, 68 agents, 122 rules, 94 workflows) | Preserved untouched (`sha256` verified against backup) |
| **Global `GEMINI.md` & `skills.json`** | Active at `C:\Users\Suresh\.gemini\config\` | Preserved untouched (`sha256` verified against backup) |
| **Global MCP (`mcp_config.json`)** | `ecc-memory-vault` (`ecc-memory-mcp.cmd`) connected & healthy (`memory_doctor` `ok: true`) | Preserved `ecc-memory-vault` identically; added `context7` |
| **Global Plugin** | `modern-web-guidance-plugin` (`1.0.1`) active (`modern-web-guidance`, `chrome-extensions`) | Preserved untouched |
| **Raw `ui-ux-pro-max` folder** | Cloned at `C:\Users\Suresh\.agents\skills\ui-ux-pro-max` without root `SKILL.md` & dependent on missing Python 3 | Preserved untouched globally; surfaced Python-free checklist in workspace |
| **Workspace `.agents/`** | Missing (`AGENTS.md`, project skills, specialist agents absent) | Created project-scoped `.agents/skills/`, `.agents/agents/`, `AGENTS.md` |

### Backup Location
Created **before** any config edit:
- `C:\Users\Suresh\.gemini\backups\antigravity-config-backup-2026-12-01\`
  - `GEMINI.md`
  - `mcp_config.json`
  - `skills.json`
  - `ecc-install-state.json`

---

## 2. Installed Components (Minimal & Hardware-Safe)

### A. Workspace Skills (`c:\Users\Suresh\Desktop\FaceReco\.agents\skills\`)

| Skill Name | Origin & License | Why Selected | How to Invoke |
| --- | --- | --- | --- |
| `systematic-debugging` | `obra/superpowers` (`MIT`) | Adds structured 4-phase root-cause tracing, defense-in-depth, and condition-based async waiting (ideal for Nikon tether polling, Electron IPC, and E2E waits) not covered by ECC `agent-introspection-debugging`. | Ask: *"Use `systematic-debugging` to trace why X is failing"* |
| `frontend-design` | `anthropics/skills` (`Apache-2.0`) | Zero-dependency editorial UI direction pairing cleanly with ECC `unslop` for luxury wedding pages and Electron studio screens. | Ask: *"Apply `frontend-design` to redesign the gallery page"* |
| `ui-ux-pro-max-checklist` | Adapted from `nextlevelbuilder/ui-ux-pro-max-skill` v2.15.0 (`MIT`) | Exposes WCAG 2.2 AA accessibility, interaction, and pre-delivery UI rules cleanly without requiring Python 3 (`quick-reference.md`, `pro-rules.md`). | Ask: *"Audit this screen with `ui-ux-pro-max-checklist`"* |
| `sharp-edges` | `trailofbits/skills` (`CC-BY-SA-4.0`) | Pure-Markdown security footgun analysis (`lang-javascript.md`, `auth-patterns.md`, `config-patterns.md`, `crypto-apis.md`); irrelevant non-JS languages excluded. | Ask: *"Run `sharp-edges` security review on src/app/api"* |
| `vowlens-electron-windows` | Custom VowLens (`Workspace`) | Electron preload/IPC isolation, `electron-builder` NSIS packaging, `userData` paths, Chokidar Windows `EBUSY` polling, and 8 GB RAM / i3 CPU limits. | Ask: *"Follow `vowlens-electron-windows` to add the desktop IPC bridge"* |
| `vowlens-cloud-storage-db` | Custom VowLens (`Workspace`) | Google Drive v3 2 MB chunked resumable sync, token isolation, Firebase biometric rules (`firestore.rules`), dual Prisma SQLite/Postgres safety. | Ask: *"Check Drive sync against `vowlens-cloud-storage-db`"* |
| `vowlens-computer-vision` | Custom VowLens (`Workspace`) | YuNet + Umeyama + SFace 128D ONNX CPU pipeline, Sharp 24 MP bounds, mandatory backup-before-migration invariant for `FaceEmbedding`. | Ask: *"Optimize CV inference using `vowlens-computer-vision`"* |

### B. Workspace Custom Specialist Agents (`c:\Users\Suresh\Desktop\FaceReco\.agents\agents\`)

Every specialist uses verified Antigravity YAML frontmatter and exact Antigravity tool identifiers (`read_file`, `write_file`, `edit_file`, `run_command`, `send_message`, etc.):

1. **`vowlens-architect`** (`VowLens Architect`)
   - *Role*: Designs system boundaries (Next.js + Electron + Prisma + cloud sync), ADRs, and 8 GB RAM / i3 performance budgets.
   - *Boundary*: Strictly **forbids destructive DB operations** (`DROP`, `TRUNCATE`, `migrate reset`, `db push --force-reset`, unbacked deletes).
2. **`vowlens-ui-ux-designer`** (`VowLens UI/UX Designer`)
   - *Role*: Crafts editorial wedding web and desktop UIs (`frontend-design`, `ui-ux-pro-max-checklist`), accessibility, and responsive layout.
   - *Boundary*: Cannot modify auth logic, DB schemas, Google Drive tokens, or CV similarity thresholds.
3. **`vowlens-cv-engineer`** (`VowLens Computer Vision Engineer`)
   - *Role*: Tunes YuNet, Umeyama alignment, SFace 128D embeddings, ONNX CPU speed, and Sharp 24 MP memory usage.
   - *Boundary*: **Cannot alter existing `FaceEmbedding` records, `Photo` rows, or production thresholds** without a verified backup + dry-run migration + explicit user consent.
4. **`vowlens-cloud-engineer`** (`VowLens Google Drive & Cloud Engineer`)
   - *Role*: Maintains Google Drive v3 chunked resumable sync, Prisma dual SQLite/Postgres compatibility, and `firestore.rules`.
   - *Boundary*: Never prints/hardcodes OAuth secrets or runs unconfirmed bulk Drive/DB wipes.
5. **`vowlens-security-auditor`** (`VowLens Security Auditor`)
   - *Role*: Audits auth, API boundaries, Electron `contextIsolation`, path sanitization, biometric privacy, and `npm audit --omit=dev`.
   - *Boundary*: **Strictly read-only tools (`read_file`, `run_command`, `send_message`)** — cannot edit files or modify `.env` / production credentials.
6. **`vowlens-qa-engineer`** (`VowLens QA Engineer`)
   - *Role*: TDD workflows, `npm test` (11 production & CV benchmark suites), Next.js builds, Playwright web/Electron E2E.
   - *Boundary*: Never weakens assertions or alters production credentials to pass tests.
7. **`vowlens-electron-engineer`** (`VowLens Windows/Electron Engineer`)
   - *Role*: Windows NSIS installer, secure `contextBridge` IPC, single-instance lock, tether daemon integration, `userData` storage.
   - *Boundary*: Enforces `contextIsolation: true` and `nodeIntegration: false`; cannot persist runtime DBs inside `Program Files` or alter biometric vectors.

*How to use agents*: Mention a specialist by name (e.g. *"Ask `vowlens-security-auditor` to audit `src/app/api/upload/`"*), select one in Antigravity's agent/subagent picker after reload, or let the coordinator delegate to them via `invoke_subagent`.

### C. Global MCP Server Added (`C:\Users\Suresh\.gemini\config\mcp_config.json`)

- **`context7`** (`@upstash/context7-mcp` v4.9.1, MIT): Lightweight on-demand stdio lookup providing live docs (`resolve-library-id`, `query-docs`) for Electron, Next.js 14, Prisma 5, Playwright, Firebase, Sharp, and ONNX Runtime.
- **`ecc-memory-vault`**: Unchanged and verified healthy (`memory_save`, `memory_search`, `memory_read`, `memory_doctor`).

### D. Workspace Rule Files
- `c:\Users\Suresh\Desktop\FaceReco\AGENTS.md` (`3,012` bytes): Documents hardware limits (8 GB RAM / Intel i3), Python-free workflow, specialist roster, verification commands (`npm test`, `npm run build`, `npm audit --omit=dev`), and includes the orchestration rule below.
- `c:\Users\Suresh\Desktop\FaceReco\.agents\rules\vowlens-autonomous-orchestration.md` (`6,939` bytes; `9,951` bytes combined expanded, under Antigravity's `24,000`-byte cap): Establishes the 9-section autonomous engineering team policy — automatic skill selection, domain specialist delegation, autonomous MCP/tool selection, strict skill workflow execution, 9-step OSS repository/tool evaluation, 11-phase lifecycle (`DISCOVER -> ... -> DOCUMENT`), minimal interruption rules, and mandatory build/test/security verification.

### E. Global CLI Tool Installed — Paperclip (`paperclipai`)
- **Repository & License**: `https://github.com/paperclipai/paperclip` (`MIT`), npm `paperclipai@2026.1117.0` (`SLSA provenance v1` attested via GitHub Actions OIDC, `node >=24.11.0`, compatible with `Node v26.13.1`).
- **Location & Footprint**: Installed globally at `C:\Users\Suresh\AppData\Roaming\npm\paperclipai.ps1` (`2,070.8 MB` on disk across 437 packages including `@paperclipai/*` 744.4 MB, `@openai/*` 422.2 MB, `opencode-*` 516.6 MB, and `@embedded-postgres` 104 MB). Uses **0 MB RAM while stopped** and leaves `FaceReco/package.json` and `C:\Users\Suresh\.gemini\config\` untouched.
- **Hardware & Security Controls**:
  - Intentionally **not** registered as a background Windows service or left running `embedded-postgres` on port `3100` so idle RAM remains available on the 8 GB / Intel i3 workstation.
  - Paperclip telemetry defaults to enabled unless `PAPERCLIP_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` is set.
  - npm 11 `allow-scripts` skipped 5 optional postinstall scripts (`@embedded-postgres/windows-x64`, `opencode-ai`, `ssh2`, `protobufjs`, `@paperclipai/server`); manual code inspection confirmed `pg-symlinks.json` is `[]` on `win32-x64` (`initdb.exe` runs cleanly as-is) and `@paperclipai/server/scripts/install-copilot-assets.mjs` only supports Linux/macOS targets.
  - Note: Paperclip documentation notes local Claude/Codex subscription sign-in requires Python 3 + provider CLI (Python 3 is absent here); API-key and local HTTP adapters work on Node.js.
- **On-Demand Launch Command** (with telemetry disabled & no background service):
  ```powershell
  $env:PAPERCLIP_TELEMETRY_DISABLED = "1"
  paperclipai onboard --no-install-service
  ```

---

## 3. Rejected Candidates & Why

| Candidate | Decision | Specific Reason |
| --- | --- | --- |
| **`obra/superpowers` (14 of 15 skills + hook)** | Rejected | `tdd-workflow`, `verification-loop`, `git-workflow`, `code-reviewer`, `intent-driven-development`, and native Antigravity subagents already cover 14 skills cleanly via ECC; Windows Git Bash `SessionStart` hook adds startup latency. Extracted only `systematic-debugging` (`root-cause-tracing.md`, `defense-in-depth.md`, `condition-based-waiting.md`). |
| **`nextlevelbuilder/ui-ux-pro-max-skill` Python scripts** | Rejected | `scripts/search.py` requires Python 3, which is not installed on this laptop. Extracted only the MIT static UX/accessibility reference guides into `ui-ux-pro-max-checklist`. |
| **`trailofbits/skills` (46 of 47 plugins)** | Rejected | Smart contract, Solidity, Rust, C++, YARA, Lean, Burp, and Android APK (`firebase-apk-scanner`) plugins do not match VowLens' stack; `supply-chain-risk-auditor` requires Python/`uv`; `insecure-defaults` uses Claude-specific harness runners. Extracted only pure-Markdown `sharp-edges` (`CC-BY-SA-4.0`) JS/TS/Auth/Config/Crypto refs. |
| **`anthropics/skills` (18 of 19 skills)** | Rejected | Office/PPTX/PDF/GIF/Claude-API skills are off-scope; `webapp-testing` requires Python Playwright and duplicates ECC `e2e-testing` & `browser-qa`. Extracted only `frontend-design` (`Apache-2.0`). |
| **`vercel-labs/skills` (`find-skills`)** | Rejected | Repo provides the `npx skills` CLI and `find-skills` prompt, duplicating Antigravity `search_marketplace` + ECC `skill-scout` (no Next.js skill inside this repo). |
| **`paperclipai/paperclip` runtime `skills/` (9 skills: `paperclip`, `agentmail`, `complain`, etc.)** | Rejected for `.agents/skills/` | Designed exclusively for agent workers inside an active Paperclip HTTP company server (`PAPERCLIP_API_URL`, `PAPERCLIP_RUN_ID`); Paperclip injects them via `paperclipai agent local-cli` only when needed rather than crowding Antigravity IDE coding context. |
| **Playwright MCP (`@playwright/mcp`)** | Rejected as always-on MCP | Overlaps Antigravity's built-in `browser` subagent and would consume 250–450 MB RAM + ~300 MB Chromium binary on an 8 GB / i3 PC. Use `@playwright/test` locally only during E2E runs (`_electron.launch()` / existing Chrome/Edge). |
| **GitHub MCP (`@modelcontextprotocol/server-github`)** | Rejected / Deferred | Requires plaintext `GITHUB_PERSONAL_ACCESS_TOKEN`; standard Git (`git 2.56.1`) already works safely without idle MCP overhead. |
| **Filesystem MCP (`@modelcontextprotocol/server-filesystem`)** | Rejected | Completely redundant with Antigravity's native sandboxed `read_file`, `write_file`, `edit_file`, and `run_command`; risks broadening filesystem scope. |
| **SQLite MCP (`mcp-sqlite`)** | Rejected | Depends on native `sqlite3` binary (`v5/6`, risky compilation on Node v26 without VS Build Tools) and bypasses Prisma ORM dual-database schema safety. |

---

## 4. Verification Results

1. **Backup & Config Integrity**: SHA-256 confirmed `GEMINI.md`, `skills.json`, `ecc-install-state.json`, and `ecc-memory-vault` remain byte-for-byte unchanged against `antigravity-config-backup-2026-12-01` (`globalSkillCount: 50`, `globalAgentsCount: 68`, `globalRulesCount: 122`).
2. **Workspace Rules Cap**: `AGENTS.md` (`3,012` bytes) + `.agents/rules/vowlens-autonomous-orchestration.md` (`6,939` bytes) = `9,951` bytes combined (`< 24,000`-byte Antigravity per-file cap).
3. **Skills & Zero Collision Check**: All 7 workspace skills passed YAML frontmatter (`name` + `description`), broken-link checks, and zero collision checks against all 50 ECC skills and 2 `modern-web-guidance-plugin` skills.
4. **Specialist Agents Validation**: All 7 `.agents/agents/*.md` files validated against Antigravity's schema with exact tool names; `vowlens-security-auditor.md` confirmed strictly read-only (`read_file`, `run_command`, `send_message`).
5. **Live MCP Handshakes**:
   - `ecc-memory-vault`: `memory_doctor` (`ok: true`) + stdio `initialize` & `tools/list` passed.
   - `context7`: stdio `initialize` (`Context7 v4.9.1`) & `tools/list` (`resolve-library-id`, `query-docs`) passed.
6. **Paperclip CLI & Embedded PostgreSQL Verification**:
   - `paperclipai --version` -> `2026.1117.0` (`exit 0`).
   - `paperclipai --help` -> full CLI subcommand table printed (`exit 0`).
   - `paperclipai doctor` -> cleanly executes and reports missing initial config at `C:\Users\Suresh\.paperclip\instances\default\config.json` (onboard intentionally deferred until first on-demand launch).
   - `@embedded-postgres/windows-x64\native\bin\initdb.exe --version` -> `initdb (PostgreSQL) 18.1` (`exit 0`).
   - *(Note: Start a new Antigravity session or reload workspace so the running IDE/App picks up the newly added `context7` MCP entry, `AGENTS.md` + `.agents/rules/vowlens-autonomous-orchestration.md`, and `.agents/skills` / `.agents/agents` menus live.)*
