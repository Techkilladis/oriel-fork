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

## 8. Focus Tab — Deep Work Feature Specification

The Focus tab is a distraction-minimised workspace inside the New Tab (Canopy) view. Its purpose: help the user eliminate distractions and stay on task. It replaces the current passive countdown timer with a structured focus workflow.

### 8.1 Current State

The Focus tab currently renders `HarborTimer` with:
- Duration selector (15m / 25m / 45m focus + 5m break)
- Start / Pause / Reset controls
- Progress bar
- Intention input ("Current task")
- Session completion notification

### 8.2 Design Principles (Post-Grilling Alignment)

- **Strict by default, bypassable with friction:** Hard block and website blocker are ON by default on the first focus session. A one-time bypass is available for each, but requires enduring a timed countdown (30 seconds for hard block, 10 seconds for website blocker) before the user can proceed. This enforces a deliberate pause without permanently trapping the user.
- **Memory efficient:** All features are designed with low-RAM constraints in mind. Session history is disk-first; sounds are lazy-loaded; the website blocklist uses a `Set` for O(1) lookups; the distraction pad is in-memory only; the timer deadline is in-memory. No feature leaks memory or holds unnecessary state.
- **Non-intrusive auto-break:** Break suggestions wait for the current session to complete before appearing. The footer timer (clickable to navigate to the Focus tab) is the primary visible timer indicator.

### 8.3 Feature Rollout Order

The features should be implemented in this order for maximum incremental value:
1. **F3 — Website Blocker** (immediate distraction elimination)
2. **F1 — Ambient Sound Mixer** (environmental masking)
3. **F2 — Hard Block Mode** (tab-level lock)
4. **F6 — Distraction Pad** (thought capture)
5. **F4 — Session History & Streaks** (motivation & analytics)
6. **F5 — Auto-Break Scheduling** (Pomodoro automation)

---

#### F1 — Ambient Sound Mixer

- **Purpose:** Mask environmental distractions with looping ambient audio.
- **Sound options (4):** Rain, Café, White Noise, Forest.
- **Format:** MP3 files bundled locally in `src/ui/themes/sounds/` (no streaming).
- **Controls:**
  - Single sound selector inline on the Focus tab (below the intention input, above the timer controls).
  - Volume slider per sound.
  - **No multi-layer mixing** — single sound only.
- **Behaviour:**
  - Audio loops seamlessly.
  - Starts automatically when the focus timer starts.
  - Stops when the timer pauses or completes.
  - **Auto-mute:** When a video element is detected playing in another browser tab, the ambient sound automatically mutes. It resumes when the video stops playing. Detection uses the `ended`/`pause` events on `<video>` elements in other webContents.
- **Storage:** Sound preferences (selected sound ID, volume level) persisted in prefs under `canopy.focusSounds` as `{ soundId: string, volume: number }`.
- **Memory:** Sounds are lazy-loaded on first play and cached in-memory. Only one sound instance is active at a time.

---

#### F2 — Hard Block Mode

- **Purpose:** When focus starts, the browser dims or locks all non-essential tabs. Only a whitelisted set stays interactive.
- **Behaviour:**
  - On timer start: all open tabs are visually dimmed (opacity overlay) and non-interactive. Clicking a dimmed tab shows a friction message ("You're in a focus session.").
  - **User-selectable overlay style:** The user can choose between:
    - **Dim overlay** — tabs are dimmed (opacity reduced) and non-interactive. Default style.
    - **Placeholder card** — tabs show a minimal placeholder card with the tab title and favicon, no page content.
  - The style is configurable globally in Settings.
  - Exiting hard block requires enduring a **30-second countdown** before the bypass is granted. The countdown is visible and not dismissible early.
  - **One-time bypass:** The bypass is one-time per session. After using it, the user must restart the timer to use hard block again.
- **Whitelist:**
  - **Domain-level whitelist** (e.g., `*.github.com`, `wikipedia.org`) — applies to all tabs on those domains.
  - **Per-tab whitelist** (e.g., a specific YouTube tab for an educational lecture) — exempts only that specific tab.
  - Both are configured in the Settings page under "Focus Tab → Whitelist".
  - Domain whitelist persists across sessions; per-tab whitelist does not (it is session-scoped).
- **Storage:** Whitelist stored in prefs under `canopy.focusWhitelist` as an array of `{ type: 'domain' | 'tab', pattern: string }`.
- **Toggle:** Hard block is **ON by default** on the first focus session. Can be disabled globally in Settings or toggled per-session via a checkbox on the Focus tab.
- **Technical:** Implemented via a browser-side content script injected into each tab's webContents. Overlay applied at the Electron window level. One overlay per tab (not one global overlay) for finer control.

---

#### F3 — Website Blocker

- **Purpose:** Prevent the user from navigating to distraction sites during a focus session.
- **Behaviour:**
  - User adds sites to a blocklist (e.g., `*.twitter.com`, `reddit.com`, `*.youtube.com`).
  - **Wildcard pattern matching** for blocklist entries (e.g., `*.example.com` matches all subdomains, `example.com` matches the exact domain).
  - During an active focus session, navigating to a blocked URL shows a **minimal friction screen** — only a countdown (10 seconds), the message ("You're in a focus session. Leave?"), and buttons (Stay / Leave). No inspirational quotes or extra content.
  - The friction screen is not dismissible instantly — it enforces a 10-second pause before allowing exit.
  - **One-time bypass:** Same as hard block — one bypass per session, 10-second countdown.
  - Outside focus sessions, blocked sites load normally.
  - **Blocker inactive when timer is paused** — if the user pauses the timer, the website blocker is temporarily disabled. Resumes when the timer restarts.
- **Blocklist management (Settings page):**
  - **Text input** — user types domain patterns manually.
  - **Suggested common sites** — a list of common distraction sites (e.g., Twitter, Reddit, YouTube, Facebook, TikTok, Instagram) with toggle buttons for quick adding/removing.
- **Storage:** Blocklist stored in prefs under `canopy.focusBlocklist` as an array of strings (domain patterns).
- **Memory:** Blocklist loaded into a `Set` at session start for O(1) URL lookup. Intercepted via `session.webRequest.onBeforeRequest` in the main process. Friction screen rendered as an Electron browser-side HTML page.

---

#### F4 — Session History & Streaks

- **Purpose:** Track completed focus blocks per day, weekly streak counter, total focus minutes.
- **Data tracked per session:**
  - Start time, end time, duration, mode (focus/break), intention, completion status (completed / interrupted).
  - **Bypass events** (if the user bypassed hard block or website blocker during the session) — logged separately, not as full session entries.
- **Display:**
  - **Summary bar on Focus tab:** "This week: 5/7 days · 3h 20m total" — updates in real time as the session status changes.
  - **Expandable session log:** Slides open below the summary bar (not a modal). Shows the last 7 sessions with date, duration, intention, and status.
- **Streak counter:** Consecutive days with at least one completed focus session.
- **Retention:** 90 days of session data retained. Older entries are pruned.
- **Storage:** **Disk-first** — session data stored locally in `src/main/persistence/focusSessions.json`. Persisted on each session completion. Loaded into memory on Focus tab open.
- **Export (future):** CSV or markdown export for use in external tools.

---

#### F5 — Auto-Break Scheduling

- **Purpose:** Automated Pomodoro cadence without manual tracking.
- **Behaviour:**
  - After **2 completed focus sessions**, auto-suggest a **5-minute break**.
  - After **4 completed focus sessions**, auto-suggest a **15-minute break**.
  - Break durations are **fixed** (not user-configurable): 5 min and 15 min.
  - The suggestion appears as a **non-intrusive chip/banner notification on the Focus tab** (not a system notification).
  - **Auto-break waits for session completion** — the suggestion does not interrupt a running focus session. It appears after the current session completes.
  - The user can accept the break (switches timer to break mode) or dismiss it (continues focus).
  - If dismissed, the suggestion does not reappear until the next break threshold is reached.
- **Footer timer:** Clicking the footer timer digits navigates to the Focus tab (if not already there).
- **Storage:** Session count tracked in memory, persisted across focus tab reopens via `canopy.focusSessionCount`.
- **Technical:** Triggers a UI notification via `setTimerNotice()` in `newTabStore`. The focus tab UI renders the suggestion as a dismissible chip.

---

#### F6 — Distraction Pad

- **Purpose:** A scratch text area where the user writes down distracting thoughts ("need to email Bob", "remember to buy milk") instead of acting on them immediately.
- **Behaviour:**
  - A small textarea at the bottom of the Focus tab, visible during focus sessions.
  - **Character limit:** 280 characters per entry (prevents excessive note-taking).
  - **Ephemeral by default** — cleared when the focus session completes or is reset.
  - **Prompt-to-pin at session end:** When the session completes, the user is prompted: "Keep this note?" with options to pin or discard. If pinned, the note is saved as a standalone entry.
  - **Timestamp on hover:** Hovering over a pinned note entry shows the timestamp (date and time) it was created.
- **Storage:** Ephemeral text is in-memory only (never written to disk). Pinned notes stored in prefs under `canopy.focusPinnedNotes` as an array of `{ text: string, timestamp: number }`.
- **Pin all:** A "Pin all" button at session end pins all text in the pad at once.
- **Technical:** Simple `<textarea>` element in `HarborTimer.tsx`. Pinned notes managed via `newTabStore`.

---

### 8.4 State Management Summary

| Feature | Primary Storage | Memory Strategy |
|---------|----------------|-----------------|
| F1 — Ambient Sound | Prefs (`canopy.focusSounds`) | Lazy-load MP3, cache in-memory, single instance |
| F2 — Hard Block | Prefs (`canopy.focusWhitelist`) | In-memory Set for whitelist lookups |
| F3 — Website Blocker | Prefs (`canopy.focusBlocklist`) | In-memory Set for O(1) URL check |
| F4 — Session History | Disk (`focusSessions.json`) | Load into memory on Focus tab open, prune >90d |
| F5 — Auto-Break | Prefs (`canopy.focusSessionCount`) | In-memory only |
| F6 — Distraction Pad | Prefs (`canopy.focusPinnedNotes`) | Ephemeral text in-memory only |

---

### 8.5 Persistence & Reload Guarantees

- **All focus state is fully preserved across browser reloads.** The timer deadline is stored in memory and restored from prefs on tab open. Sound preferences, blocklist, whitelist, pinned notes, and session history are all persisted to disk and restored on startup.
- **No state is lost on navigation or reload within the Focus tab.**

---

## 7. Verification Criteria

- `npm run typecheck` passes cleanly with all removed modules unwired from `src/main/`, `src/shared/`, `src/preload/`, and `src/ui/`.
- `npm run build` succeeds.
- `npm run dist` (or `electron-builder --win --x64 --win nsis`) is configured for Windows x64 NSIS only.
- Default search engine is DuckDuckGo, search suggestions are off, no background Google requests occur on launch/idle, and tab sleep triggers at 7 minutes (with LRU awake-tab cap enforced).
