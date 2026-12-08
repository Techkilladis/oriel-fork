import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runChecks } from '../scripts/check-ui.mjs'

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

describe('Settings (208px Sub-Rail + 704px Column) & Sunlit Study Theme Picker (#46)', () => {
  it('lays out oriel://settings with a 208px --frame sub-rail, 56px sticky header, 704px column of 12px --card-solid cards, and narrow viewport collapse', () => {
    const tokens = read('src/shared/tokens.css')
    const css = read('src/ui/settings/settings.css')
    const tsx = read('src/ui/settings/Settings.tsx')

    // 208px rail and 704px column tokens
    assert.match(tokens, /--settings-rail:\s*208px/)
    assert.match(tokens, /--settings-column:\s*704px/)

    // Sub-rail uses 208px --frame with live Find filter and sliding active indicator
    assert.match(css, /\.rail\s*\{[^}]*width:\s*var\(--settings-rail\)[^}]*background:\s*var\(--frame\)/)
    assert.match(css, /\.rail-white\s*\{[^}]*background:\s*var\(--card-solid\)/)
    assert.match(tsx, /class="st-find"/)
    assert.match(tsx, /class="rail-white"/)

    // 56px sticky header with clamp(24px, 2.8vw, 28px) display title and 704px column
    assert.match(css, /\.st-head\s*\{[^}]*min-height:\s*56px/)
    assert.match(css, /\.st-head\s*\{[^}]*position:\s*sticky/)
    assert.match(css, /\.st-head h1\s*\{[^}]*font-size:\s*clamp\(24px,\s*2\.8vw,\s*28px\)/)
    assert.match(css, /\.st-column\s*\{[^}]*max-width:\s*var\(--settings-column\)/)

    // 12px (--radius-lg) --card-solid cards with 9-10% ink hairlines
    assert.match(css, /\.card-st\s*\{[^}]*background:\s*var\(--card-solid\)[^}]*border-radius:\s*var\(--radius-lg\)/)
    assert.match(css, /\.card-st\s*\{[^}]*border:\s*1px solid var\(--hairline\)/)

    // Narrow viewport collapse <= 760px and <= 390px
    assert.match(css, /@media\s*\(max-width:\s*760px\)/)
    assert.match(css, /@media\s*\(max-width:\s*390px\)/)
  })

  it('uses sentence-case 12px group labels, 32px neutral --frame 1.5px-stroke icon boxes, 40x24 xl Switches, and JetBrains Mono keycaps', () => {
    const css = read('src/ui/settings/settings.css')
    const controls = read('src/ui/settings/controls.tsx')
    const settingsTsx = read('src/ui/settings/Settings.tsx')
    const symbols = read('src/ui/settings/symbols.tsx')

    // Sentence-case 12px group labels (no .toUpperCase() in GroupBlock or Results)
    assert.equal(controls.includes('.toUpperCase()'), false)
    assert.equal(/class="found-head"[\s\S]{0,160}\.toUpperCase\(\)/.test(settingsTsx), false)
    assert.match(css, /\.st-group-head\s*\{[^}]*font-size:\s*12px/)
    assert.match(css, /\.st-group-head\s*\{[^}]*font-weight:\s*500/)
    assert.match(css, /\.found-head\s*\{[^}]*font-size:\s*12px/)

    // 32px neutral --frame icon boxes with 16px 1.5px-stroke Symbol
    assert.match(css, /\.sr-tile\s*\{[^}]*width:\s*32px;[^}]*height:\s*32px;[^}]*background:\s*var\(--frame\)/)
    assert.match(css, /\.sr-tile\s*\{[^}]*border:\s*1px solid var\(--hairline\)/)
    assert.match(controls, /class="sr-tile"><Symbol[^>]*size=\{16\}[^>]*strokeWidth=\{1\.5\}/)
    assert.match(symbols, /strokeWidth\?:\s*number/)

    // 40x24 --radius-xl Switch and 32px --radius-md Pill
    assert.match(css, /\.st-sw\s*\{[^}]*width:\s*40px;[^}]*height:\s*24px;[^}]*border-radius:\s*var\(--radius-xl\)/)
    assert.match(css, /\.st-sw-knob\s*\{[^}]*width:\s*18px;[^}]*height:\s*18px/)
    assert.match(css, /\.pill-st\s*\{[^}]*height:\s*32px;[^}]*border-radius:\s*var\(--radius-md\)/)

    // JetBrains Mono keycaps
    assert.match(css, /\.st-find-key\s*\{[^}]*font-family:\s*var\(--font-mono\)/)
    assert.match(css, /\.kbset-key\s*\{[^}]*font-family:\s*var\(--font-mono\)/)
    assert.match(css, /\.keybox\s*\{[^}]*font-family:\s*var\(--font-mono\)/)
  })

  it('orders Sunlit Study variations and Backdrop calm above secondary palette swatches in Settings › Themes', () => {
    const tsx = read('src/ui/themes/ThemesPage.tsx')
    const css = read('src/ui/themes/themes.css')

    // Imports Sunlit Study variants, Backdrop calm scrim options, and Natural palettes
    assert.match(tsx, /SCENE_VARIANTS/)
    assert.match(tsx, /SCRIM_OPTIONS/)
    assert.match(tsx, /NATURAL_PALETTES/)

    // Persists canopy.scene, canopy.scrim, and canopy.palette
    assert.match(tsx, /'canopy\.scene'/)
    assert.match(tsx, /'canopy\.scrim'/)
    assert.match(tsx, /'canopy\.palette'/)

    // Ordering: Sunlit Study variations -> Backdrop calm -> Color palettes -> Custom background
    const idxVariants = tsx.indexOf('<For each={SCENE_VARIANTS}')
    const idxScrim = tsx.indexOf('SCRIM_OPTIONS.map')
    const idxPalettes = tsx.indexOf('<For each={NATURAL_PALETTES}')
    const idxCustom = tsx.indexOf('options={families}')
    assert.ok(idxVariants > -1 && idxScrim > idxVariants, 'Backdrop calm must follow Sunlit Study variations')
    assert.ok(idxPalettes > idxScrim, 'Secondary palette swatches must follow Backdrop calm')
    assert.ok(idxCustom > idxPalettes, 'Custom background options must follow palette swatches')

    // Themes CSS styles for Sunlit Study scene grid and palette swatches
    assert.match(css, /\.th-scenes\s*\{/)
    assert.match(css, /\.th-palettes\s*\{/)
    assert.match(css, /\.th-palette\[aria-pressed="true"\]/)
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
