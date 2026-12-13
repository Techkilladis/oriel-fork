---
name: Pane — Obsidian (direction C, Structured workspace)
description: Quiet, professional near-black workspace for every Pane surface — a 260px sidebar panel, a page card with its own bar, Inter + Roboto Mono, one cobalt accent and emerald for Focus. Mockups in design/obsidian/, system in design/obsidian/design-system.md.
colors:
  obsidian-window: "#030003"
  obsidian-surface: "#080608"
  obsidian-card: "#101010"
  obsidian-control: "#111111"
  obsidian-control-hover: "#171517"
  obsidian-edge: "#242124"
  obsidian-card-edge: "#252125"
  obsidian-hair: "#1A171A"
  obsidian-ink: "#F5F4F5"
  obsidian-ink-pure: "#FFFFFF"
  obsidian-muted: "#888888"
  obsidian-dim: "#808080"
  obsidian-faint: "#666666"
  accent-cobalt: "#2F6DF6"
  accent-cobalt-text: "#6B9BFF"
  focus-emerald: "#31C48D"
  focus-emerald-ink: "#062418"
  danger: "#D93036"
  danger-text: "#FF8A8D"
  graphite-window: "#18181A"
  graphite-surface: "#1D1D20"
  graphite-card: "#242427"
  light-window: "#F2F2F4"
  light-surface: "#FFFFFF"
  light-card: "#FAFAFA"
  light-edge: "#E6E6E8"
  light-ink: "#0B0B0C"
  light-muted: "#5F5F65"
typography:
  page-title:
    fontFamily: "Inter Variable, Inter, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: "28px"
    letterSpacing: "-0.4px"
  wordmark:
    fontFamily: "Inter Variable, Inter, Segoe UI, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    letterSpacing: "-0.6px"
  body:
    fontFamily: "Inter Variable, Inter, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  small:
    fontFamily: "Inter Variable, Inter, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  label:
    fontFamily: "Roboto Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 400
    letterSpacing: "0.6px"
  clock:
    fontFamily: "Roboto Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "44px"
    fontWeight: 400
    letterSpacing: "-1.5px"
  timer:
    fontFamily: "Roboto Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "88px"
    fontWeight: 400
    letterSpacing: "-3px"
rounded:
  sm: "6px"
  md: "8px"
  btn: "10px"
  lg: "12px"
  xl: "18px"
  pill: "20px"
spacing:
  card-gap: "12px"
  sidebar: "272px"
  card-bar: "48px"
  settings-rail: "220px"
  settings-column: "640px"
  list-column: "760px"
components:
  button-primary:
    backgroundColor: "{colors.accent-cobalt}"
    textColor: "#FFFFFF"
    rounded: "{rounded.btn}"
    height: "34px"
  button-focus:
    backgroundColor: "{colors.focus-emerald}"
    textColor: "{colors.focus-emerald-ink}"
    rounded: "{rounded.lg}"
    height: "40px"
  tab-row:
    backgroundColor: "{colors.obsidian-control}"
    textColor: "{colors.obsidian-ink}"
    rounded: "{rounded.lg}"
    height: "36px"
  bookmark-tile:
    backgroundColor: "{colors.obsidian-card}"
    textColor: "{colors.obsidian-ink}"
    rounded: "{rounded.xl}"
    padding: "18px"
  search-field:
    backgroundColor: "{colors.obsidian-control}"
    textColor: "{colors.obsidian-ink-pure}"
    rounded: "{rounded.lg}"
    height: "60px"
---

# Design

<!-- impeccable:design-map -->
Name: Pane — Obsidian (direction C, Structured workspace)
Mockups: `design/obsidian/*.html` (open in a browser) · live canvas: Superdesign project "Pane — Obsidian Redesign"
System: `design/obsidian/design-system.md` · tokens: `src/shared/tokens.css`
Looks (`data-look` + `data-palette` on every root, `src/ui/lib/theme.ts`):
- **Obsidian (default, dark):** `#030003` window, `#080608` sidebar & page card, `#101010` cards, `#111111` controls, `#242124` / `#252125` edges, `#F5F4F5` ink, `#2F6DF6` cobalt accent, `#31C48D` emerald for Focus
- **Graphite (dark):** `#18181A` window, `#1D1D20` surface, `#242427` cards, same inks and accents
- **Light:** `#F2F2F4` window, `#FFFFFF` surface, `#FAFAFA` cards, `#E6E6E8` edges, `#0B0B0C` ink, same cobalt
- Optional New Tab wallpaper (`newtab.wallpaper`: none | night | grain | image) under a solid scrim (`newtab.wallpaperDim`, 78%); none by default
Fonts: Inter Variable (UI 400/500/600) and Roboto Mono (labels, URLs, times, keycaps, timers; `tabular-nums`), bundled with Fontsource (no remote fonts)
Layout: 12px card gap; sidebar panel (272 incl. gap) with brand, address chip, PINNED tiles (3 × 52px), TODAY rows (36px); page card with a 48px bar (back/forward/reload, title, Focus pill, window buttons); websites as a sheet 6px in; Settings 220 rail + 640 column; list pages 760 column; New Tab 900 (`1fr 280px`)
Radius: sm 6, md 8, btn 10, lg 12 (rows, inputs), xl 18 (panels, cards, tiles), pill 20
Don't:
- Don't add gradients, glows, glass blur on chrome, emoji, sparkle icons, coloured letter badges, keyboard-hint footers on pages, or a second accent colour.
- Don't use pure `#FFF` except input text and timer digits, or the retired Linen & Stone / Mist / Cedar / Vellum colours and Plus Jakarta Sans / JetBrains Mono (check-ui bans them).
- Don't use `#666` for text people read: it is for icons and placeholders only; text greys are ≥ 4.5:1 (`#808080` and up on Obsidian).
Do:
- Do let hierarchy come from ink, not boxes: hairline edges, mono uppercase section labels, one accent per screen.
- Do use `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, 150–200ms colour/border transitions, never `transition: all`, and keep `prefers-reduced-motion`, `prefers-reduced-transparency` and `forced-colors` guards.
- Do keep every surface keyboard operable with a visible focus ring (2px cobalt).
