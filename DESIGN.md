---
name: Pane New Tab — Sunlit Study (Linen & Stone)
description: Calm, atmospheric New Tab sanctuary anchored in Sunlit Study photography across Daylight, Evening, Night, and Rain variations over the Linen & Stone palette, designed in OpenPencil (design/pane-home.fig) and prototyped in prototype/cozy-sanctuary.html.
colors:
  linen-ground: "#F6F3EC"
  linen-frame: "#ECE7DD"
  linen-card: "#FCFBF7"
  linen-ink: "#1E2421"
  linen-secondary: "#4B554F"
  linen-muted: "#67706A"
  linen-accent: "#3F5E46"
  linen-rain-ground: "#F2F4F1"
  linen-rain-frame: "#E6EBE6"
  linen-dark-ground: "#151917"
  linen-dark-frame: "#1B201E"
  linen-dark-card: "#222926"
  linen-dark-ink: "#EEECE5"
  linen-dark-secondary: "#B0B9B3"
  linen-dark-muted: "#8B958F"
  linen-dark-accent: "#84A98C"
typography:
  display:
    fontFamily: "Plus Jakarta Sans Variable, Plus Jakarta Sans, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(24px, 2.8vw, 28px)"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  clock:
    fontFamily: "JetBrains Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "clamp(26px, 3vw, 32px)"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Plus Jakarta Sans Variable, Plus Jakarta Sans, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.25
  label:
    fontFamily: "JetBrains Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "14px"
spacing:
  rail-pad: "24px"
  grid-gap: "12px"
components:
  button-primary:
    backgroundColor: "{colors.linen-accent}"
    textColor: "#F8FAF7"
    rounded: "{rounded.md}"
    padding: "0 20px"
    height: "36px"
  home-tile:
    backgroundColor: "{colors.linen-card}"
    textColor: "{colors.linen-ink}"
    rounded: "{rounded.lg}"
    padding: "12px"
    height: "64px"
  search-field:
    backgroundColor: "{colors.linen-card}"
    textColor: "{colors.linen-ink}"
    rounded: "{rounded.lg}"
    padding: "0 8px 0 16px"
    height: "52px"
  focus-anchor:
    backgroundColor: "{colors.linen-card}"
    textColor: "{colors.linen-ink}"
    rounded: "{rounded.md}"
    padding: "4px 8px 4px 12px"
    height: "40px"
---

# Design

<!-- impeccable:design-map -->
Name: Pane New Tab — Sunlit Study (Linen & Stone)
Design File: `design/pane-home.fig` (OpenPencil — `Cozy Sanctuary Concept` page)
Prototype HTML: `prototype/cozy-sanctuary.html` (Assets: `prototype/assets/scenes/sunlit-{study,evening,night,rain}.jpg`)
Palettes & Scene Variations (`Sunlit Study`):
- **Daylight (Default):** `#F6F3EC` ground, `#ECE7DD` frame, `#FCFBF7` card, `#1E2421` ink, `#3F5E46` moss accent (`sunlit-study.jpg`)
- **Evening:** Warm golden-amber sunset scrim over `#F6F3EC` / `#ECE7DD` / `#FCFBF7` / `#3F5E46` (`sunlit-evening.jpg`)
- **Night (Dusk):** `#151917` ground, `#1B201E` frame, `#222926` card, `#EEECE5` ink, `#84A98C` sage accent (`sunlit-night.jpg`)
- **Rain:** `#F2F4F1` ground, `#E6EBE6` frame, `#FCFBF7` card, `#1E2421` ink, `#3F5E46` moss accent (`sunlit-rain.jpg`)
- **Shared Repo Palettes (`src/shared/tokens.css`):** Botanical Mist, Cedar & Clay, and Vellum & Ink remain available in shared app tokens.
Fonts: Plus Jakarta Sans Variable (display `500`, UI `400`/`500`); JetBrains Mono / Cascadia Mono (clock, keycaps, timer)
Spacing: 4px grid (`240px` sidebar, `56px` top rail, `64px` bottom deck, `24px` rail-pad, `704px` workspace column, `12px` grid-gap, `32px` icon boxes)
Radius: sm 6px, md 8px, lg 12px, xl 14px (concentric: `12px` dock − `4px` pad = `8px` button)
Don't:
- Don't add eyebrow/kicker labels, AI sparkle icons, ambient sound chrome, keyboard hint footers, or rainbow tile badges that compete with the photography.
- Don't draw a second inner focus outline on `#searchInput` or `#anchorInput` inside `.search-field` / `.anchor-pill`; let `:focus-within` carry the unified focus ring.
- Don't use gradient text, glowing halos, pure `#000`/`#FFF` dark-mode halation, `transition: all`, `scale(0)` entrances, or `ease-in` curves.
Do:
- Do keep chrome quiet (`9–10%` ink hairlines, soft neutral shadows, `16px` monochrome `1.5px`-stroke SVG site icons in `32px` neutral boxes) so the *Sunlit Study* photography carries the atmosphere.
- Do use `font-variant-numeric: tabular-nums` on all clock, timer, and numeric readouts, and period-free context headlines (`Monday, December 7` / `Sunlit Study · Daylight`).
- Do use `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)` on compositor-only `transform`/`opacity` (`0.97` press scale, sliding dock/scrim indicators, origin-aware popover, dual-layer backdrop crossfade), and preserve `prefers-reduced-motion: reduce`, `prefers-reduced-transparency: reduce`, and `forced-colors: active`.
Full: .impeccable/design-full.md (read a section when you need its detail)
