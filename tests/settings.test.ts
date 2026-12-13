import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runChecks } from '../scripts/check-ui.mjs'

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

describe('Settings (220px rail + 640px column, Obsidian) & Appearance (#66, #67)', () => {
  it('lays out oriel://settings with a 220px rail, a 22px page title, a 640px column of 18px cards, and narrow viewport collapse', () => {
    const tokens = read('src/shared/tokens.css')
    const css = read('src/ui/settings/settings.css')
    const tsx = read('src/ui/settings/Settings.tsx')

    assert.match(tokens, /--settings-rail:\s*220px/)
    assert.match(tokens, /--settings-column:\s*640px/)

    // the rail: Find, then the sections, the chosen one raised
    assert.match(css, /\.rail\s*\{[^}]*width:\s*var\(--settings-rail\)[^}]*background:\s*var\(--ground\)/)
    assert.match(css, /\.rail-white\s*\{[^}]*background:\s*var\(--raised\);[^}]*border:\s*1px solid var\(--card-edge\)/)
    assert.match(tsx, /class="st-find"/)
    assert.match(tsx, /class="rail-white"/)

    // the head and the column
    assert.match(css, /\.st-head\s*\{[^}]*position:\s*sticky/)
    assert.match(css, /\.st-head h1\s*\{[^}]*font-size:\s*var\(--fs-page-title\);[^}]*font-weight:\s*600/)
    assert.match(css, /\.st-column\s*\{[^}]*max-width:\s*calc\(var\(--settings-column\) \+ 48px\)/)

    // mono group labels over 18px cards, rows without icon boxes
    assert.match(css, /\.st-group-head, \.found-head\s*\{[^}]*font-family:\s*var\(--font-mono\);[^}]*text-transform:\s*uppercase/)
    assert.match(css, /\.card-st\s*\{[^}]*border-radius:\s*var\(--radius-xl\);[^}]*background:\s*var\(--card-solid\);[^}]*border:\s*1px solid var\(--card-edge\)/)
    assert.match(css, /\.sr-tile\s*\{\s*display:\s*none;/)

    assert.match(css, /@media\s*\(max-width:\s*760px\)/)
    assert.match(css, /@media\s*\(max-width:\s*390px\)/)
  })

  it('shares the Obsidian controls: 32x18 cobalt switch, 34px buttons, raised segments and mono keycaps', () => {
    const css = read('src/ui/settings/settings.css')
    const dropdown = read('src/ui/lib/dropdown.css')

    assert.match(css, /\.st-sw\s*\{[^}]*width:\s*32px;[^}]*height:\s*18px/)
    assert.match(css, /\.st-sw\.on\s*\{\s*background:\s*var\(--accent\);/)
    assert.match(css, /\.pill-st\s*\{[^}]*height:\s*34px;[^}]*border-radius:\s*var\(--radius-btn\)/)
    assert.match(css, /\.pill-st\.filled\s*\{[^}]*background:\s*var\(--accent\)/)
    assert.match(css, /\.pill-st\.red\s*\{[^}]*color:\s*var\(--danger-text\);[^}]*background:\s*var\(--danger-wash\)/)
    assert.match(css, /\.st-seg-knob\s*\{[^}]*background:\s*var\(--raised\)/)
    assert.match(dropdown, /\.dd-button\s*\{[^}]*height:\s*32px/)

    assert.match(css, /\.st-find-key\s*\{[^}]*font-family:\s*var\(--font-mono\)/)
    assert.match(css, /\.kbset-key\s*\{[^}]*font-family:\s*var\(--font-mono\)/)
    assert.match(css, /\.keybox\s*\{[^}]*font-family:\s*var\(--font-mono\)/)
  })

  it('offers Obsidian, Graphite, Light and Auto, and the optional New Tab wallpaper, in Appearance', () => {
    const tsx = read('src/ui/settings/Settings.tsx')
    const index = read('src/ui/settings/index.json')
    assert.match(tsx, /\['obsidian', 'Obsidian'/)
    assert.match(tsx, /\['graphite', 'Graphite'/)
    assert.match(tsx, /void set\('canopy\.palette', v\)/)
    assert.match(index, /"id": "newtab\.wallpaper"/)
    assert.match(tsx, /case 'newtab\.wallpaper'/)
    assert.match(tsx, /aria-label="Dim wallpaper"/)
  })

  it('keeps only custom backgrounds in Settings › Themes: no Sunlit scenes, backdrop calm or retired palettes', () => {
    const tsx = read('src/ui/themes/ThemesPage.tsx')
    assert.doesNotMatch(tsx, /SCENE_VARIANTS|SCRIM_OPTIONS|NATURAL_PALETTES/)
    assert.doesNotMatch(tsx, /'canopy\.(scene|scrim|palette)'/)
    assert.match(tsx, /Custom background/)
    assert.match(tsx, /options=\{families\}/)
  })

  it('styles Extensions and Keyboard & Mouse with 32px neutral boxes, accessible toggles, and JetBrains Mono keycaps without UI lint errors', () => {
    const extTsx = read('src/ui/extensions/SettingsPage.tsx')
    const extCss = read('src/ui/extensions/extensions.css')
    const shortcutsTsx = read('src/ui/settings/Shortcuts.tsx')

    // Extensions: 32px neutral --frame icon box, 16px 1.5px-stroke fallback icon, accessible Switch
    assert.match(extCss, /\.extset-icon\s*\{[^}]*width:\s*32px;[^}]*height:\s*32px;[^}]*background:\s*var\(--frame\)/)
    assert.match(extCss, /\.extset-icon\s*\{[^}]*border:\s*1px solid var\(--hairline\)/)
    assert.match(extTsx, /<Symbol[^>]*name="puzzlepiece\.extension"[^>]*size=\{16\}[^>]*strokeWidth=\{1\.5\}/)
    assert.match(extTsx, /<Switch[\s\S]*?label=/)

    // Keyboard & Mouse: accessible KeyBox button with aria-label
    assert.match(shortcutsTsx, /class="kbset-key"[^>]*aria-label=/)

    // UI lint guardrails pass
    const failures = runChecks()
    assert.deepEqual(failures, [])
  })
})
