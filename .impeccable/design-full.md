---
name: Pane New Tab — Sunlit Study (Linen & Stone)
description: Calm, atmospheric New Tab sanctuary anchored in Sunlit Study photography across Daylight, Evening, Night, and Rain variations over the Linen & Stone palette, designed in OpenPencil (design/pane-home.fig) and prototyped in prototype/cozy-sanctuary.html.
---

## Overview

Pane's New Tab surface follows a **Sunlit Study (Linen & Stone)** aesthetic: a calm, grounded, distraction-free workspace that keeps the existing three-band layout and controls intact while replacing flat wireframe fills with full-bleed *Sunlit Study* photography across four time and weather variations (**Daylight**, **Evening**, **Night**, and **Rain**).

- **OpenPencil Source:** `design/pane-home.fig` (`Cozy Sanctuary Concept` page — 4 screens covering Daylight, Evening, Night Focus Mode, and Rain Atmosphere Picker)
- **Interactive Prototype:** `prototype/cozy-sanctuary.html` (backed by `prototype/assets/scenes/sunlit-study.jpg`, `sunlit-evening.jpg`, `sunlit-night.jpg`, `sunlit-rain.jpg`)

## Colors & Scene Variations

- **Daylight (`sunlit-study.jpg`):** `#F6F3EC` ground, `#ECE7DD` frame, `#FCFBF7` (`rgba(252, 251, 247, 0.90)`) card, `#1E2421` ink, `#4B554F` secondary, `#67706A` muted, `#3F5E46` moss accent.
- **Evening (`sunlit-evening.jpg`):** Shares `Linen & Stone` Daylight surfaces with a warm amber-linen radial scrim (`rgba(246, 238, 224, 0.70)` center to `0.14` edge).
- **Night (`sunlit-night.jpg`):** `#151917` ground, `#1B201E` frame, `#222926` (`rgba(28, 34, 31, 0.88)`) card, `#EEECE5` ink, `#B0B9B3` secondary, `#8B958F` muted, `#84A98C` sage accent.
- **Rain (`sunlit-rain.jpg`):** `#F2F4F1` misty slate-linen ground, `#E6EBE6` frame, `#FCFBF7` card, `#1E2421` ink, `#3F5E46` moss accent.
- **Calibrated Radial Scrim:** User-selectable `Soft` (`0.72`), `Balanced` (`1.0`), or `Crisp` (`0.92` full-plane wash) keeps the center column legible (`>= 4.5:1`) while leaving the oak desk, coffee mug, notebook, and indoor plants visible around the perimeter.
- **Quiet Chrome:** Surfaces rely on `9–10%` ink hairlines and neutral shadows (`0 1px 2px` / `0 8px 24px`) with monochrome `currentColor` website icons inside `32px` neutral `--frame` boxes—reserving `--accent` strictly for primary actions (`Submit`, `Start focus`), active tab/focus dots, and active selection rings.

## Typography

- **Headline & UI:** `Plus Jakarta Sans Variable` (`24–28px` weight `500`, `-0.02em` tracking on period-free date headlines like `Monday, December 7`; `13px` weight `500` on tile titles/active items and `400` on secondary labels/hosts).
- **Clock, Keycaps & Timer:** `JetBrains Mono` / `Cascadia Mono` with `font-variant-numeric: tabular-nums`.

## Layout

- **App Shell & Three-Band Grid:** Collapsible `240px` left tab sidebar + main page card (`56px` top utility rail, `minmax(0, 1fr)` centered scrollable workspace, `64px` bottom Focus & Dock deck).
- **In-Flow Sanctuary Column (`min(704px, 100%)`):** Period-free date headline + clock (`24H`/`12H`), single-line `Focus` intention bar (`40px`, synced with Focus Mode and launched via `Begin`), `52px` search `Field` (unified `:focus-within` ring, no inner input outline), and 4-column `Home Grid` (`12px` gap, `2` columns `<= 680px`, `1` column `<= 360px`).
- **Removed Clutter:** No ambient sound controls, no bottom keyboard shortcut hint bar, no rainbow tile badges, and no AI sparkle icons.

## Shapes & Motion

- **Concentric Radii (4px grid):** `6px` (`--radius-sm`) for keycaps and small chips, `8px` (`--radius-md`) for rail controls, sidebar rows, dock buttons, tile icon badges, and focus anchor bar, `12px` (`--radius-lg`) for the page card, bookmark tiles, search field, and dock container, `14px` (`--radius-xl`) for the Atmosphere popover and Focus sheet.
- **Motion:** Unified curve `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`; `140ms` press scale (`0.97`), `180ms`/`140ms` interruptible origin-aware popover (`top left`), `200ms` sliding dock/scrim indicators, `400ms` dual-layer backdrop crossfade, `220ms`/`150ms` `Overview <-> Focus` view swap, `180ms` initial mount rise (`0–80ms` stagger), 1-frame `.theme-switching` suppression on polarity changes, no animation on keyboard shortcuts (`Ctrl+L` / `Ctrl+S`), and `@media (prefers-reduced-motion: reduce)` opacity-only fallbacks.
