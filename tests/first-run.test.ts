import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { runChecks } from '../scripts/check-ui.mjs'
import { validateReleaseNotesFile } from '../scripts/release-helpers.mjs'

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

describe('First-Run Onboarding (FirstRunSetup) & Release Notes Sign-Off (#49)', () => {
  it('styles FirstRunSetup as a centered 560px 14px --card-solid sheet with 3-step progress, --frame toggle chips, 1.5px SVG checkmarks, and 36px --accent CTA', () => {
    assert.equal(existsSync(new URL('../src/ui/settings/setup.css', import.meta.url)), true)

    const tsx = read('src/ui/settings/FirstRunSetup.tsx')
    const css = read('src/ui/settings/setup.css')

    // Imports its dedicated stylesheet without modifying settings.css
    assert.match(tsx, /import\s+['"]\.\/setup\.css['"]/)

    // No raw Unicode checkmark or decorative sparkles/confetti in FirstRunSetup
    assert.equal(tsx.includes('✓'), false)
    assert.equal(/sparkle|confetti|✨|🎉/i.test(tsx), false)

    // Crisp 1.5px-stroke SVG checkmark inside ToggleChip
    assert.match(tsx, /<svg[^>]*stroke-width="1\.5"/)

    // 3-step progress indicators and step label
    assert.match(tsx, /harbor-setup-steps/)
    assert.match(tsx, /harbor-setup-dot/)
    assert.match(tsx, /Step \{stepIndex\(\) \+ 1\} of 3/)

    // Dropdown profile selector
    assert.match(tsx, /<Dropdown[\s\S]*label="Profile"/)

    // Centered 560px max-width, 14px (--radius-xl) --card-solid sheet, --shadow-lg, --hairline
    assert.match(css, /\.harbor-setup-root\s*\{[\s\S]*display:\s*grid;[\s\S]*place-items:\s*center;/)
    assert.match(css, /\.harbor-setup-shell\s*\{[^}]*max-width:\s*560px/)
    assert.match(css, /\.harbor-setup-shell\s*\{[^}]*background:\s*var\(--card-solid\)/)
    assert.match(css, /\.harbor-setup-shell\s*\{[^}]*border-radius:\s*var\(--radius-xl\)/)
    assert.match(css, /\.harbor-setup-shell\s*\{[^}]*box-shadow:\s*var\(--shadow-lg\)/)
    assert.match(css, /\.harbor-setup-shell\s*\{[^}]*border:\s*1px solid var\(--hairline\)/)

    // --frame toggle chips & 36px --accent primary CTA
    assert.match(css, /\.harbor-setup-chip\s*\{[^}]*background:\s*var\(--frame\)/)
    assert.match(css, /\.harbor-setup-chip\[aria-pressed="true"\]\s*\{[^}]*border-color:\s*var\(--accent\)/)
    assert.match(css, /\.harbor-setup-btn\s*\{[^}]*height:\s*36px/)
    assert.match(css, /\.harbor-setup-btn\.harbor-primary\s*\{[^}]*background:\s*var\(--accent\)[^}]*color:\s*var\(--accent-ink\)/)
  })

  it('supports keyboard navigation, a11y media fallbacks, and narrow-viewport 2->1 responsive stacking without UI lint errors', () => {
    const tsx = read('src/ui/settings/FirstRunSetup.tsx')
    const css = read('src/ui/settings/setup.css')

    // Esc dismiss (respecting defaultPrevented for Dropdown) and shell focus management across steps
    assert.match(tsx, /e\.key === 'Escape' && !e\.defaultPrevented/)
    assert.match(tsx, /tabIndex=\{-1\}/)
    assert.match(tsx, /goStep/)

    // :focus-visible rings across interactive controls
    assert.match(css, /\.harbor-setup-skip:focus-visible/)
    assert.match(css, /\.harbor-setup-btn:focus-visible/)
    assert.match(css, /\.harbor-setup-browser:focus-visible/)
    assert.match(css, /\.harbor-setup-chip:focus-visible/)

    // Accessibility media guards
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/)
    assert.match(css, /@media\s*\(prefers-reduced-transparency:\s*reduce\)/)
    assert.match(css, /@media\s*\(forced-colors:\s*active\)/)

    // Responsive 2 -> 1 chip column stacking <= 520px and narrow <= 360px handling without horizontal overflow
    assert.match(css, /@media\s*\(max-width:\s*520px\)\s*\{[\s\S]*\.harbor-setup-chips\s*\{\s*grid-template-columns:\s*1fr;/)
    assert.match(css, /@media\s*\(max-width:\s*360px\)/)
    assert.match(css, /overflow-x:\s*hidden/)

    assert.deepEqual(runChecks(), [])
  })

  // Shipped in 0.1.52: the release moved these notes out of unreleased.md
  // (scripts/release-helpers.mjs promote-notes), which each release resets.
  it('published clean, user-facing Sunlit Study release notes in release-notes/v0.1.52.md', () => {
    const result = validateReleaseNotesFile('release-notes/v0.1.52.md')
    assert.equal(result.ok, true, result.errors.join('; '))
    assert.equal(validateReleaseNotesFile('release-notes/unreleased.md').ok, true)

    const notes = read('release-notes/v0.1.52.md')

    // Summarizes the full Sunlit Study (Linen & Stone) overhaul including Settings, Downloads/History/Archive, Passwords/Error pages, and First-Run Setup
    assert.match(notes, /Linen & Stone/i)
    assert.match(notes, /Sunlit Study/i)
    assert.match(notes, /Settings/i)
    assert.match(notes, /Downloads.*History.*Archive/i)
    assert.match(notes, /Passwords/i)
    assert.match(notes, /What's New/i)
    assert.match(notes, /error pages/i)
    assert.match(notes, /First-Run Setup/i)
  })
})
