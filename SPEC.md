# Oriel Fork — Technical Specification

> Captured from the architecture & module grilling session (base upstream: `https://github.com/carpaaaaa/oriel.git` at `v0.1.37`).

---

## 1. Fork & Repository Strategy

- **Upstream remote:** Add `https://github.com/carpaaaaa/oriel.git` as `upstream`.
- **Branching:** Bring `upstream/main` into `oriel-fork`'s `main`, preserving full git history and tags so future upstream Electron, Chromium, and extension fixes can be cherry-picked or merged cleanly.
- **Origin remote:** `https://github.com/Techkilladis/oriel-fork`.

---

## 2. Target Platform, Build & Auto-Updater

- **OS & Architecture:** Windows **x64 only** (remove `arm64` build targets).
- **Installer:** **NSIS installer only** (remove `portable` target and Microsoft Store `appx` configuration).
- **Auto-Updater:** Keep `electron-updater`, pointed at `Techkilladis/oriel-fork` GitHub releases (`package.json` → `build.publish`).
- **Branding:** Keep `Oriel` as the temporary `productName` until the UI redesign and final naming are decided.

---

## 3. Privacy, Network & Zero Google Pings

- **Zero Telemetry:** Preserve upstream's zero-telemetry stance (no analytics, no usage reporting).
- **Default Search Engine:** Set default search engine to **DuckDuckGo** with remote search suggestions **off** by default.
- **No Pinging Google:**
  - Disable Chromium background networking, Safe Browsing pings, metrics/field-trials, and automatic spellcheck dictionary downloads.
  - Disable automatic background extension update checks to Google (`clients2.google.com`).
  - Keep `electron-chrome-extensions` + `electron-chrome-web-store` **on-demand only** — Web Store requests occur only when the user explicitly visits the Chrome Web Store or installs an extension.
- **Built-in Shield:** Keep `@ghostery/adblocker`, `pages/stealth.ts` (anti-adblock script shims), HTTPS-first, Global Privacy Control (GPC), and click-ID stripping **enabled by default**.
- **Local-Only Persistence:** Keep local-only storage on disk (browsing history, cookies, bookmarks, spaces, form autofill, open-tab session restore, and the DPAPI + Windows Hello password vault). Nothing is sent externally.

---

## 4. Low-RAM & Memory Management

1. **Aggressive Tab Sleeping (`src/main/tabs/sleep.ts`):**
   - Default idle sleep timeout: **7 minutes (`420s`)**.
   - Memory-pressure timeout (`memoryTight()`): **2 minutes (`120s`)** when free system RAM is below 15% or 1.5 GB.
   - **Hard awake-tab cap:** Cap active background tabs (LRU, e.g. max **4–5** awake background tabs), sleeping the least-recently-used tab when exceeded.
   - **Exemptions:** Keep tabs awake if they are on-screen, pinned in the active space, loading, audible, capturing mic/camera, actively downloading, marked "Keep Awake", or holding unsent typed form input (`holdsTyping`).
2. **Chromium / Electron Process & Flag Tuning (`src/main/index.ts`):**
   - Cap renderer processes (e.g. `--renderer-process-limit`).
   - Disable background networking, prefetch/prerender, and unused Chromium background services.

---

## 5. Backend Module Inventory (`src/main/`)

### 5.1 Core Infrastructure (Kept)
- `model/` — Application state store and preferences
- `views/` — `BaseWindow` and `WebContentsView` lifecycle
- `net/` — Single `session.webRequest` router
- `win/` — Windows native helpers (icons, DPAPI/Windows Hello bindings)
- `contextmenu/` — Right-click context menus
- `persistence/` — Local disk persistence for prefs, bookmarks, tabs, and windows

### 5.2 Feature Modules & Sub-modules — Kept
- `extensions/` — `electron-chrome-extensions` + `electron-chrome-web-store` (on-demand only, no background Google update pings)
- `field/` — Address & search bar engine (local history/bookmark/tab autocomplete; remote suggestions off)
- `data/` — Bookmarks, history, favicons (`icons.ts`), `spaces.ts`, `forms.ts`, and DPAPI + Windows Hello password vault (`vault.ts`, `passwords.ts`, `hello.ts`)
- `settings/` — `downloads.ts`, `permissions.ts`, `browser.ts` (default browser), `updater.ts` (fork releases), `passkeys.ts`, `wipe.ts` (optional clear-on-quit)
- `themes/` — Themes, wallpapers, and appearance
- `translate/` — On-device translation (`@browsermt/bergamot-translator` + `eld`)
- `import/` — Browser importer
- `tabs/` — Core tab management, `sleep.ts`, `sync.ts` (folder sync), `sitepanel.ts`, `reading.ts`, `previews.ts`
- `pages/` — `shield.ts`, `privacy.ts`, `lists.ts`, `stealth.ts`, `reader.ts`, `peek.ts`, `devmode.ts`, `smooth.ts`, `escape.ts`, `ground.ts`, `links.ts`
- `window/` — `split.ts` (Split View), `dusk.ts` (force dark mode on light pages), `column.ts`, `edges.ts`, `zoom.ts`, `power.ts`, `pagefull.ts`, `frame.ts`

### 5.3 Removed Modules & Sub-modules
- `hide/` — Hide Elements / Element Zapper
- `bench/` (and upstream `test/` harness) — Automated Python test socket server
- `settings/star.ts` — Post-update GitHub star / coffee prompt
- `tabs/player.ts`, `pages/float.ts`, `pages/ghost.ts` — Floating video / PiP mini-window
- `tabs/little.ts` — Little popup windows for external links (external links open in the full browser instead)
- `pages/capture.ts` — Built-in page screenshot capture tool

---

## 6. UI Plan

- **Phase 1 (Current):** Leave `src/ui/` working as-is while implementing and verifying all fork, privacy, RAM, build, and backend module changes.
- **Phase 2 (Next):** Design and build the new minimalistic UI in `src/ui/` once UI inspiration is shared.

---

## 7. Verification Criteria

- `npm run typecheck` passes cleanly with all removed modules unwired from `src/main/`, `src/shared/`, `src/preload/`, and `src/ui/`.
- `npm run build` succeeds.
- `npm run dist` (or `electron-builder --win --x64 --win nsis`) is configured for Windows x64 NSIS only.
- Default search engine is DuckDuckGo, search suggestions are off, no background Google requests occur on launch/idle, and tab sleep triggers at 7 minutes (with LRU awake-tab cap enforced).
