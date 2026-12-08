import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runChecks } from '../scripts/check-ui.mjs'

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

describe('Passwords, Release Notes & Network Error Pages (#48)', () => {
  it('standardizes oriel://passwords onto 56px header, 704px column, 44px :focus-within search, 32px --frame icon boxes, hairline Windows Hello reveal row, and --danger two-step confirmation', () => {
    const tsx = read('src/ui/pages/Passwords.tsx')
    const css = read('src/ui/pages/pages.css')

    // 56px inner header & 704px centered column
    assert.match(tsx, /pg-header/)
    assert.match(tsx, /pg-col/)
    assert.match(css, /\.pg-header\s*\{[^}]*min-height:\s*56px/)
    assert.match(css, /\.pg-col\s*\{[^}]*max-width:\s*704px/)

    // 44px :focus-within search field without inner focus outline
    assert.match(tsx, /pw-search/)
    assert.match(css, /\.pw-search\s*\{[^}]*height:\s*44px/)
    assert.match(css, /\.pw-search:focus-within\s*\{[^}]*border-color:\s*var\(--accent\)/)
    assert.match(css, /\.pw-search input:focus-visible\s*\{[^}]*outline:\s*none/)

    // 32px neutral --frame monochrome 1.5px-stroke site icon boxes
    assert.match(tsx, /icon-box-32/)
    assert.match(tsx, /stroke-width="1\.5"/)

    // Inline Windows Hello reveal row with 1px hairline divider and no nested bordered card
    assert.match(css, /\.pw-accounts\s*\{[^}]*border-top:\s*1px solid var\(--hairline\)/)
    assert.equal(/\.pw-edit\s*\{[^}]*border:/.test(css), false)

    // Two-step --danger / --danger-text confirmation for entry deletion & Remove All
    assert.match(tsx, /confirmingRemove/)
    assert.match(tsx, /confirmingRemoveAll/)
    assert.match(css, /var\(--danger\)/)
    assert.match(css, /var\(--danger-text\)/)

    // Narrow viewport responsiveness (<= 390px / <= 320px)
    assert.match(css, /@media\s*\(max-width:\s*480px\)/)
    assert.match(css, /\.pw-foot-row\s*\{[^}]*flex-wrap:\s*wrap/)
  })

  it('updates oriel://release-notes to 56px header, 704px column, 12px --card-solid cards, and Plus Jakarta Sans + JetBrains Mono hierarchy', () => {
    const tsx = read('src/ui/pages/ReleaseNotes.tsx')
    const css = read('src/ui/pages/pages.css')

    // 56px inner header & 704px centered column
    assert.match(tsx, /pg-header/)
    assert.match(tsx, /pg-col/)
    assert.match(tsx, /pg-card\s+rn-version/)

    // 12px (--radius-lg) --card-solid cards
    assert.match(css, /\.pg-card\s*\{[^}]*background:\s*var\(--card-solid\)/)
    assert.match(css, /\.pg-card\s*\{[^}]*border-radius:\s*var\(--radius-lg\)/)

    // Plus Jakarta Sans + JetBrains Mono hierarchy
    assert.match(css, /\.rn-name\s*\{[^}]*font-family:\s*var\(--font-mono\)/)
    assert.match(css, /\.rn-date\s*\{[^}]*font-family:\s*var\(--font-mono\)[^}]*font-variant-numeric:\s*tabular-nums/)
    assert.match(css, /\.rn-item\s*\{[^}]*font-family:\s*var\(--font-ui\)/)
    assert.match(css, /\.rn-head\s*\{[^}]*flex-wrap:\s*wrap/)
  })

  it('styles network/load error pages as a calm centered 12px --card-solid card with a 32px --unsafe icon box, recovery copy, and --accent Try again button without UI lint errors', () => {
    const chromeTsx = read('src/ui/chrome/Chrome.tsx')
    const appCss = read('src/ui/app.css')

    // Card structure, 32px --unsafe monochrome 1.5px-stroke icon box, recovery copy, and Try again button
    assert.match(chromeTsx, /class="error-page"/)
    assert.match(chromeTsx, /class="error-card"/)
    assert.match(chromeTsx, /class="icon-box-32 error-icon"/)
    assert.match(chromeTsx, /stroke-width="1\.5"/)
    assert.match(chromeTsx, /class="error-retry"[\s\S]*?>Try again<\/button>/)

    // Calm centered 12px (--radius-lg) --card-solid card & --unsafe icon box & --accent Try again button
    assert.match(appCss, /\.error-page\s*\{[^}]*display:\s*grid;[^}]*place-items:\s*center/)
    assert.match(appCss, /\.error-card\s*\{[^}]*background:\s*var\(--card-solid\)/)
    assert.match(appCss, /\.error-card\s*\{[^}]*border-radius:\s*var\(--radius-lg\)/)
    assert.match(appCss, /\.error-icon\s*\{[^}]*color:\s*var\(--unsafe\)/)
    assert.match(appCss, /\.error-url\s*\{[^}]*overflow-wrap:\s*anywhere/)
    assert.match(appCss, /\.error-retry\s*\{[^}]*background:\s*var\(--accent\)[^}]*color:\s*var\(--accent-ink\)/)

    // check-ui.mjs passes cleanly across src/ui/
    assert.deepEqual(runChecks(), [])
  })
})
