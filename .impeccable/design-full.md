---
name: Pane New Tab — Architectural Blueprint & Vellum
description: Warm drafting-vellum daylight and cyanotype-night operational start surface for the Pane desktop browser.
colors:
  vellum-ground: "#f4f1ea"
  vellum-surface: "#eae5da"
  vellum-card: "#ffffff"
  vellum-ink: "#14213d"
  vellum-muted: "#475569"
  vellum-accent: "#2563eb"
  cyanotype-ground: "#0e1a2b"
  cyanotype-surface: "#142338"
  cyanotype-card: "#182b45"
  cyanotype-ink: "#eff4fb"
  cyanotype-muted: "#94a3b8"
  cyanotype-accent: "#60a5fa"
typography:
  display:
    fontFamily: "Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "clamp(22px, 2.8vw, 30px)"
    fontWeight: 650
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  clock:
    fontFamily: "ui-monospace, Cascadia Mono, Consolas, monospace"
    fontSize: "clamp(24px, 3vw, 32px)"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.2
  label:
    fontFamily: "ui-monospace, Cascadia Mono, Consolas, monospace"
    fontSize: "11.5px"
    fontWeight: 600
    letterSpacing: "0.08em"
rounded:
  sm: "3px"
  md: "4px"
spacing:
  rail-pad: "28px"
  grid-gap: "10px"
components:
  button-primary:
    backgroundColor: "{colors.vellum-accent}"
    textColor: "#ffffff"
    rounded: "{rounded.sm}"
    padding: "0 20px"
    height: "36px"
  home-tile:
    backgroundColor: "{colors.vellum-surface}"
    textColor: "{colors.vellum-ink}"
    rounded: "{rounded.md}"
    padding: "0 28px 0 12px"
    height: "62px"
  search-field:
    backgroundColor: "{colors.vellum-card}"
    textColor: "{colors.vellum-ink}"
    rounded: "{rounded.md}"
    padding: "0 12px 0 16px"
    height: "52px"
---

## Overview

Pane's New Tab surface follows an **Architectural Blueprint & Vellum** visual system: a fast, hairline-ruled operational workbench that switches polarity between warm drafting vellum in daylight (`morning`, `afternoon`) and deep cyanotype blueprint at dusk and night (`evening`, `night`).

## Colors

- **Daylight Vellum:** Ground `#f4f1ea`, secondary rail/tile surface `#eae5da`, elevated card/field `#ffffff`, primary ink `#14213d`, muted ink `#475569`, blueprint cobalt accent `#2563eb`.
- **Night Cyanotype:** Ground `#0e1a2b`, secondary rail/tile surface `#142338`, elevated card/field `#182b45`, primary ink `#eff4fb`, muted ink `#94a3b8`, luminous blueprint blue accent `#60a5fa`.
- **Custom Theme Scrim:** When a custom wallpaper or theme is active (`data-custom-wall="true"`), a calibrated translucent scrim (`rgba(244, 241, 234, 0.72)` light / `rgba(14, 26, 43, 0.76)` dark) preserves `>= 4.5:1` text contrast.

## Typography

- **Greeting & UI:** System UI sans (`Segoe UI`, `system-ui`) with tight `-0.025em` tracking on headings.
- **Telemetry & Time:** Tabular monospace (`ui-monospace, Cascadia Mono, Consolas, monospace`, `font-variant-numeric: tabular-nums`) reserved strictly for the wall clock, focus timer countdown, sheet tag, and `Home Grid` coordinate indices (`A1`–`D4`).

## Layout

- **Three-band grid:** `56px` top dimension-ruled utility rail, `1fr` centered operational workspace (`min(720px, calc(100% - 28px))`), and `72px` bottom Focus & Dock deck.
- **Drafting Grid:** Optional `32px x 32px` 1px hairline drafting grid on `.vellum-stage` (toggled via `data-grid="on|off"`).
- **Home Grid:** 4-column matrix (`repeat(4, minmax(0, 1fr))`, `10px` gap) collapsing to 2 columns below `640px`.

## Elevation & Depth

- Flat tonal layering (`ground` -> `surface` -> `card`) bounded by `1px` rules (`--vellum-rule`) and `1.5px` strong frames (`--vellum-rule-strong`) on the active search `Field`, Focus sheet, and Atmosphere popover.

## Shapes

- Crisp architectural radii: `3px` for controls, chips, buttons, and icon badges; `4px` for the search `Field`, `Home Grid` tiles, dock, and popovers.

## Components

- **Search Field (`.field`):** `52px` tall framed input with `1.5px` strong border and `#2563eb` / `#60a5fa` focus ring.
- **Home Grid Tile (`.home-tile`):** `62px` tall tile showing coordinate index (`A1`–`D4`), favicon/monogram, title, domain host, and hover-revealed 3-dot SVG action menu.
- **Focus Sheet (`.vellum-focus-sheet`):** `460px` max-width card with mode heading, `tabular-nums` timer, horizontal hairline progress track, intention input, preset buttons (`15m`, `25m`, `45m`, `Break`), and primary Start/Pause + Reset controls.
- **New Tab Dock (`.harbor-dock`):** Bottom-center segmented bar (`Overview`, `Focus`, `Bookmarks`).

## Do's and Don'ts

### Do:
- **Do** use `font-variant-numeric: tabular-nums` on all time, timer, and coordinate readouts.
- **Do** keep `1px` rules and `3px`/`4px` radii consistent across all New Tab controls.
- **Do** preserve `prefers-reduced-motion: reduce` by disabling transitions.

### Don't:
- **Don't** add eyebrow/kicker labels above headings.
- **Don't** use gradient text, blurred pill blobs, or unicode glyphs in place of SVG icons.
- **Don't** add news feeds, promotional cards, or decorative chrome that competes with `Field` and `Home Grid`.
