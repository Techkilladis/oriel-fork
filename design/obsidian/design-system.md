# Pane — Design System ("Obsidian")

Replaces the Sunlit Study / Linen & Stone look. Derived from the user's chosen reference (minimal obsidian new-tab with sidebar tabs) and adapted to everything Pane actually does. Goal: **quiet, professional, uncluttered**. Every screen should feel like a well-made developer tool, not a mood board.

## Product context
Pane is a small, fast desktop browser for Windows (Electron + SolidJS). Users live in it all day: developers, designers, knowledge workers.

Key surfaces (all in scope):
- **Window shell**: vertical tab sidebar (default, 240–268px) + one rounded page card where websites render. Alternative top tab strip.
- **New Tab**: search/address field, bookmarks grid, optional greeting/clock, optional wallpaper. Has a **Focus** mode (timer, single intention, distraction blocking).
- **Internal pages** (open in a tab, render inside the page card): Settings (section rail + column of grouped rows), History, Downloads, Passwords, Archived tabs, Themes, Shortcuts, What's New.
- **Overlays**: command/address field (Ctrl+L / Ctrl+T), tab switcher (Ctrl+Tab), context menus, bookmark popover, downloads peek, permission prompts, update popup, first-run setup.

Sidebar contents that must exist somewhere (can be reorganised, made quieter, or tucked away — but not lost): back / forward / reload, hide-sidebar toggle, pinned sites, tab rows (favicon, title, close on hover, audio/loading state), tab groups (colour-tinted), New tab, Spaces (switch between sets of tabs), downloads / bookmarks / extensions buttons.

JTBD: get to a site fast; keep many tabs organised without visual noise; enter a focused work block; change settings without hunting.

## Principles
1. **Restraint over decoration.** Near-black surfaces, hairline borders, one accent. No gradients, no glows (except the 8px status-dot halo), no glassmorphism, no drop-shadow stacks.
2. **Hierarchy through ink, not boxes.** Five grey ink levels do the work; borders only where a surface needs an edge.
3. **Mono for metadata.** Section labels, URLs/domains, counts, shortcuts, timers in mono. Everything else in sans.
4. **Fewer things on screen.** If a control isn't needed in the default state, it appears on hover or lives in a menu. No keyboard-hint footers, no badges that compete with content.
5. **Wallpaper is optional and subordinate.** Default New Tab has no wallpaper. When the user turns one on, it sits behind the page card content at low opacity under a heavy obsidian scrim (≥ 70%) — chrome never becomes translucent glass.

## Color tokens (dark, primary)
| Token | Value | Use |
|---|---|---|
| `--bg-obsidian` | `#030003` | Window background behind sidebar + card |
| `--bg-surface` | `#080608` | Sidebar panel, page card |
| `--bg-card` | `#101010` | Cards/tiles inside surfaces |
| `--bg-control` | `#111111` | Inputs, buttons, active tab row |
| `--bg-control-hover` | `#171517` | Hover for controls/cards |
| `--border-window` | `#242124` | Edge of sidebar/card/inputs |
| `--border-card` | `#252125` | Edge of tiles, active row |
| `--border-focus` | `#262226` (hover) → focus ring `#3a3a3a` | Hover/focus edges |
| `--ink-primary` | `#f5f4f5` | Titles, active text |
| `--ink-pure` | `#ffffff` | Input text, timer digits only |
| `--ink-muted` | `#888888` | Secondary text, inactive controls |
| `--ink-mono` | `#7c7c7c` | Mono section labels (≥4.5:1 on surface) |
| `--ink-hint` | `#666666` | Icons at rest and placeholders only — never body text |
| `--ink-dim` | `#7c7c7c` | Inactive tab titles, domains (raised from reference #555 for 4.5:1 contrast) |
| `--ink-url` | `#808080` | Tertiary text: times, key hints (raised from #444) |
| `--accent-cobalt` | `#2f6df6` | The ONE accent: selection, links, primary action, focus ring tint, active toggle |
| `--status-emerald` | `#31c48d` | Focus mode / success / secure only |
| `--status-emerald-ink` | `#062418` | Text on emerald |
| `--danger` | `#e5484d` | Destructive actions, errors only |
| Tab-group tints | blue `#2f6df6`, green `#31c48d`, amber `#d9a23b`, red `#e5484d`, violet `#8b7cf6` at 10–12% alpha | Group washes / dots only |

Optional light mode (secondary, same restraint): `#f7f7f8` window, `#ffffff` surface, `#fafafa` card, borders `#e6e6e8`, ink `#0b0b0c / #6b6b70 / #9a9aa0`, same cobalt/emerald.

## Typography
- Sans: **Inter** 400/500/600 (`'Inter', -apple-system, 'Segoe UI', sans-serif`)
- Mono: **Roboto Mono** 400/500
- Scale:
  - Wordmark 22/26, 600, tracking −0.7px
  - Page title (internal pages) 22/28, 600, −0.4px
  - Section heading 15/20, 500
  - Body / tab title 14/20, 400 (active 400 in `--ink-primary`)
  - Card name 15/20, 500
  - Small 13/18
  - Mono label 11/16, uppercase, +0.6px tracking, `--ink-mono`
  - Mono URL/meta 12/16, `--ink-dim`
  - Timer 72px mono, −2px, tabular-nums
- `font-variant-numeric: tabular-nums` on all numbers.

## Spacing & layout
- 4px base grid. Window padding 16px; gap between sidebar and card 16px.
- Sidebar: 268px wide, padding 20/16/16; tab rows 40px tall (10px/12px padding), gap 4px.
- Page card padding 24px 32px; content column max 740px (New Tab), 640px (Focus), 720px (Settings column) with a 200px section rail.
- Bookmark grid: 4 columns, 16px gap; tiles 20px padding.

## Radius
window/card/tiles 18px · controls/inputs/rows 12px · small buttons 8px · pills 20–24px · dots 50%. Nested corners stay concentric.

## Components
- **Tab row**: transparent at rest, `--ink-dim`; hover rgba(255,255,255,.025) + `--ink-muted`; active `--bg-control` + 1px `--border-card` + `--ink-primary`. 16px favicon/glyph, title ellipsis, close "×" 20px appears on hover/active.
- **Section label**: mono uppercase 11px `--ink-mono`, 8px left inset.
- **Search field**: 60px, `--bg-control`, 1px `--border-window`, radius 12, 18px search icon `--ink-hint`, 16px input text, trailing quiet hint.
- **Bookmark tile**: `--bg-card`, 1px `--border-card`, radius 18, 18px line icon top-left, name 15/500 + mono domain 12 bottom.
- **Primary button**: cobalt (or emerald in Focus context) fill, 14/600, radius 12, padding 10/22. **Secondary**: `--bg-control` + border, `--ink-muted`.
- **Segmented/preset control**: track `--bg-surface` + border, radius 12, 4px pad; active segment `--bg-control` + `--border-card`.
- **Pill**: radius 20, `--bg-control` + border, 12/500 text, optional 6px status dot.
- **Settings row**: 14px label + 13px `--ink-muted` description on left, control on right; rows separated by 1px `--border-window` hairlines inside an 18px-radius `--bg-card` group.
- **Toggle**: 32×18 track, off `#222`, on cobalt; knob white.
- **Menus/popovers**: `--bg-card` + 1px `--border-card`, radius 12, 6px pad, 32px rows, a single soft shadow `0 12px 32px rgba(0,0,0,.5)`.
- **Icons**: 1.75px-stroke line icons, 16px (chrome) / 18px (content), round caps/joins, `currentColor`. No filled or colourful icons; site favicons allowed at 16px in tab rows and tiles.

## Motion
- `cubic-bezier(0.22, 1, 0.36, 1)` for movement; 150–200ms colour/border transitions; 520ms for the Home ↔ Focus horizontal slide; 450ms window fade-in; content rises 12px on entry. Never `transition: all`. Respect `prefers-reduced-motion`.

## Don'ts
- No photography by default; no scene chips, ambient-sound chrome, weather, quotes, or greetings competing with search.
- No gradient text, neon, purple gradients, glass blur on chrome, emoji, sparkle icons, "New ✨" badges.
- No more than one accent colour visible per screen besides emerald status.
- Don't use pure `#fff` except input text and timer digits.
