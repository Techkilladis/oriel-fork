# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Focused Windows users and builders using Pane (`oriel-fork`), a small, fast desktop browser for Windows. When opening a New Tab, they are either jumping directly into a task (typing a URL or search query, opening a saved site) or settling into a focused work session without news-feed or ad clutter.

## Product Purpose

Pane is a lightweight, fast desktop browser for Windows built with Electron, SolidJS, and Vite. Its New Tab surface serves as a fast, local-first start page and workspace launchpad that gets users to their destination or into a focused session immediately.

## Positioning

A fast, local-first browser start surface with zero news feeds, algorithmic clutter, or ads—combining instant search/navigation, one-click Home Grid bookmark tiles, an integrated focus timer, and optional time-of-day/weather scenes with ambient audio.

## Operating Context

- Desktop Windows application (`Pane`, Electron + SolidJS) where the New Tab page renders inside the browser viewport (`src/ui/tabs/`, `src/ui/themes/`).
- Users interact via keyboard (instant typing into the address/search `Field`, `Ctrl+T` new tabs) and mouse/pointer (clicking `Home Grid` bookmark tiles, toggling focus timer or scene controls).
- Domain terminology follows `GLOSSARY.md` (e.g., `Home Grid`, `Top-Edge Reveal Bar`, `Fullscreen Clock`, `New Tab Dock`).

## Capabilities and Constraints

- **Must preserve:**
  - Instant search/address `Field` integration (`src/ui/field/Field.tsx`).
  - `Home Grid` bookmark tiles (`src/ui/tabs/HomeGrid.tsx`) sourced from the `Home` folder or top-level bookmarks, supporting click, middle-click/Ctrl-click new tab, and context/action menu (`Open in new tab`, `Remove bookmark`).
  - Integrated focus timer (`HarborTimer` / focus session controls with start/pause/reset/presets).
  - Time-of-day / weather scenes (`morning`, `afternoon`, `evening`, `night`; `clear`, `rain`, `fog`, `starlight`) and Web Audio ambient soundscapes (`canopyAudio`).
- **Technical constraints:**
  - Built with SolidJS + Vite + TypeScript (`npm run typecheck`, `npm run build`).
  - Must respect `state.prefs` theme preferences (`themePrefs(state.prefs)`), local storage persistence, and existing Electron IPC commands (`cmd({ do: ... })`).
  - Must not break existing browser tests (`tests/newtab-dock-bookmarks.test.ts` or related specs unless intentionally updated with the redesign).

## Brand Commitments

- Product name: **Pane** (in `oriel-fork`).
- Voice: calm, direct, concise, free of hype or promotional filler.
- Existing bundled assets in `src/ui/themes/assets/` (`bg_morning.jpg`, `bg_afternoon.jpg`, `bg_evening.jpg`, `bg_night.jpg`, `harbor-dusk.jpg`, `default-image.jpg`).

## Evidence on Hand

- Existing implementation in `src/ui/themes/HarborHome.tsx`, `src/ui/themes/HarborTimer.tsx`, `src/ui/themes/harbor.css`, `src/ui/tabs/HomeGrid.tsx`, `src/ui/tabs/tabs.css`, and `src/ui/themes/canopyAudio.ts`.
- Product vocabulary in `GLOSSARY.md`.

## Product Principles

1. **Speed first:** Opening a New Tab must feel instantaneous and immediately ready for typing or one-click navigation.
2. **Zero feed clutter:** No news feeds, sponsored tiles, or engagement traps—every element earns its space on screen.
3. **Local-first & calm:** State, scenes, timer, and ambient audio run locally with zero external tracking.
4. **Focused utility:** Search, `Home Grid` bookmarks, focus timer, and atmosphere work together without competing for attention.
