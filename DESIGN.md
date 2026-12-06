---
name: Pane New Tab — Architectural Blueprint & Vellum
description: Warm drafting-vellum daylight and cyanotype-night operational start surface for the Pane desktop browser.
colors:
  vellum-ground: "#f4f1ea"
  vellum-surface: "#eae5da"
  vellum-card: "#ffffff"
  vellum-ink: "#14213d"
  vellum-muted: "#475569"
  vellum-accent: "#14213d"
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

# Design

<!-- impeccable:design-map -->
Name: Pane New Tab — Architectural Blueprint & Vellum
Colors: primary: vellum-accent #14213d; neutral: vellum-ground #f4f1ea; neutral: cyanotype-ground #0e1a2b
Fonts: Segoe UI (display, body); ui-monospace (clock, label)
Spacing: rail-pad 28px, grid-gap 10px
Radius: sm 3px, md 4px
Don't:
- Don't add eyebrow/kicker labels above headings.
- Don't use gradient text, blurred pill blobs, or unicode glyphs in place of SVG icons.
- Don't add news feeds, promotional cards, or decorative chrome that competes with `Field` and `Home Grid`.
Do:
- Do use `font-variant-numeric: tabular-nums` on all time, timer, and coordinate readouts.
- Do keep `1px` rules and `3px`/`4px` radii consistent across all New Tab controls.
- Do preserve `prefers-reduced-motion: reduce` by disabling transitions.
Full: .impeccable/design-full.md (read a section when you need its detail)
