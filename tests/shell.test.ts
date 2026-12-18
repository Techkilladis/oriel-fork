import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { defaults } from '../src/shared/prefs.ts'
import { STRIP, revealRegion } from '../src/main/window/edgesCore.ts'
import { runChecks } from '../scripts/check-ui.mjs'

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

describe('Browser Shell defaults & Reveal geometry', () => {
  it('defaults sidebar.width to 272px (a 248px panel inset by the 12px card gap)', () => {
    assert.equal(defaults['sidebar.width'], 272)
    const storeTs = read('src/ui/lib/store.ts')
    assert.match(storeTs, /sidebar:\s*\{[^}]*width:\s*272\b/)
    const sidebarTsx = read('src/ui/sidebar/Sidebar.tsx')
    assert.match(sidebarTsx, /do:\s*'sidebar\.resize',\s*width:\s*272\b/)
  })

  it('keeps revealRegion bounded inside visual bounds across normal and narrow widths', () => {
    const r = revealRegion({ x: 40, y: 30, width: 480, height: 420 }, { x: 0, y: 0, width: 560, height: 500 }, 0)
    assert.deepEqual(r, { x: 40, y: 30, width: 480, height: STRIP + 12 })
  })
})

describe('Browser Shell Obsidian Contracts', () => {
  it('draws the sidebar as a panel with the Pane mark, address chip, mono labels, 52px pinned tiles and 36px rows', () => {
    const tokensCss = read('src/shared/tokens.css')
    const sidebarCss = read('src/ui/sidebar/sidebar.css')
    const sidebarTsx = read('src/ui/sidebar/Sidebar.tsx')
    const pinsTsx = read('src/ui/sidebar/Pins.tsx')
    const layoutTs = read('src/ui/sidebar/layout.ts')
    const deriveTs = read('src/ui/sidebar/derive.ts')

    assert.match(tokensCss, /--card-radius:\s*var\(--radius-xl\)/)
    assert.match(tokensCss, /--row:\s*36px\b/)

    // the panel, its brand and the address chip
    assert.match(sidebarCss, /\.sidebar::before\s*\{[^}]*background:\s*var\(--rail\);[^}]*border:\s*1px solid var\(--hairline\);[^}]*border-radius:\s*var\(--radius-xl\)/)
    assert.match(sidebarTsx, /import paneIcon from '\.\.\/chrome\/pane-icon\.svg'/)
    assert.match(sidebarTsx, /class="brand-name">Pane</)
    assert.match(sidebarTsx, /<AddressLine height=\{36\} \/>/)
    assert.match(sidebarTsx, /class="side-label">Pinned</)
    assert.match(sidebarTsx, /class="side-label">Today</)
    assert.match(sidebarCss, /\.side-label\s*\{[^}]*font-family:\s*var\(--font-mono\);[^}]*text-transform:\s*uppercase/)
    // back, forward and reload live in the card's bar now
    assert.doesNotMatch(sidebarTsx, /<Helm/)

    // rows and tiles
    assert.match(deriveTs, /rowHeight = \(\) => \(P\.iconColumn\(\) \? 36 : P\.roomy\(\) \? 40 : 36\)/)
    assert.match(sidebarCss, /\.row\.live \.ground\s*\{[^}]*background:\s*var\(--raised\);[^}]*var\(--card-edge\)/)
    assert.match(layoutTs, /const gap = 6, square = 52/)
    assert.match(layoutTs, /Math\.min\(3, Math\.max\(1, fits\)\)/)
    assert.match(pinsTsx, /class="pin-name"/)

    // no colour washes: groups are a dot and a hairline
    assert.match(sidebarCss, /\.wash\s*\{\s*display:\s*none;/)
    assert.match(sidebarCss, /\.group-dot\s*\{[^}]*border-radius:\s*50%/)
  })

  it('puts back/forward/reload, the title and the Focus pill in the card bar, the page measured under it', () => {
    const cardBar = read('src/ui/chrome/CardBar.tsx')
    const chrome = read('src/ui/chrome/Chrome.tsx')
    const appCss = read('src/ui/app.css')
    const frameTs = read('src/ui/chrome/frame.ts')

    assert.match(cardBar, /aria-label="Back"/)
    assert.match(cardBar, /aria-label="Forward"/)
    assert.match(cardBar, /class="card-bar-title"/)
    assert.match(cardBar, /export function FocusPill/)
    assert.match(chrome, /<div class="card-slot" ref=\{slot\}/)
    assert.match(appCss, /\.card-bar\s*\{[^}]*height:\s*var\(--card-bar\)/)
    assert.match(appCss, /\.card-slot\s*\{[^}]*top:\s*var\(--card-bar\)/)
    assert.match(appCss, /\.focus-pill\.running\s*\{[^}]*background:\s*var\(--focus\)/)
    // the bar moves the window as a title bar does
    assert.match(frameTs, /const BAR = '\.card-bar'/)
  })

  it('unifies Folded Drawer, Top Tab Strip, and Top-Edge Reveal Bar with translucent material, concentric radii, 14px reveal plate, and a tabular-nums FullscreenClock in the sidebar only', () => {
    const sidebarCss = read('src/ui/sidebar/sidebar.css')
    const tabbarCss = read('src/ui/tabbar/tabbar.css')
    const tabbarTsx = read('src/ui/tabbar/TabBar.tsx')
    const appCss = read('src/ui/app.css')
    const foldTsx = read('src/ui/sidebar/Fold.tsx')
    const registerTsx = read('src/ui/chrome/register.tsx')
    const footTsx = read('src/ui/sidebar/Foot.tsx')

    // Translucent material + backdrop-filter across Fold, TabBar, Reveal
    assert.match(sidebarCss, /\.fold-out\s*\{[^}]*background:\s*var\(--raised\);[^}]*backdrop-filter:\s*blur\(12px\)/)
    assert.match(tabbarCss, /\.tabbar\s*\{[^}]*background:\s*var\(--rail\);[^}]*backdrop-filter:\s*blur\(12px\)/)
    assert.match(appCss, /\.reveal-strip\s*\{[^}]*background:\s*var\(--rail\);[^}]*backdrop-filter:\s*blur\(12px\)/)

    // Reduced-transparency fallbacks
    assert.match(sidebarCss, /@media\s*\(prefers-reduced-transparency:\s*reduce\)/)
    assert.match(tabbarCss, /@media\s*\(prefers-reduced-transparency:\s*reduce\)/)
    assert.match(appCss, /@media\s*\(prefers-reduced-transparency:\s*reduce\)/)

    // Top Tab Strip active tab pill uses --card-solid and --radius-md (8px)
    assert.match(tabbarCss, /\.strip-tab\.live\s+\.ground\s*\{[^}]*background:\s*var\(--card-solid\)/)
    assert.match(tabbarTsx, /class="tab-dot"/)

    // Folded drawer concentric inner radius (12px / --radius-lg)
    assert.match(foldTsx, /12px|var\(--radius-lg\)/)

    // 14px (--radius-xl) reveal plate; the clock is the sidebar's only, never in the Reveal Bar
    assert.match(appCss, /\.reveal-strip\s*\{[^}]*border-radius:[^;]*var\(--radius-xl\)/)
    assert.match(footTsx, /export\s+function\s+FullscreenClock/)
    assert.doesNotMatch(registerTsx, /FullscreenClock/)
    assert.match(appCss, /\.fullscreen-clock\s*\{[^}]*font-variant-numeric:\s*tabular-nums/)
    assert.match(sidebarCss, /\.fullscreen-clock\s*\{[^}]*--font-mono/)
    assert.match(sidebarCss, /\.fullscreen-clock\s*\{[^}]*font-variant-numeric:\s*tabular-nums/)
  })

  it('renders 4px --accent Top-Border Loading Bar and highlights focused Split View pane with --accent', () => {
    const appCss = read('src/ui/app.css')
    const loadingTsx = read('src/ui/chrome/LoadingBar.tsx')

    assert.match(appCss, /\.top-loading-bar\s*\{[^}]*top:\s*0;[^}]*height:\s*4px;/)
    assert.match(appCss, /\.top-loading-bar\s+span\s*\{[^}]*background:\s*var\(--accent\)/)
    assert.doesNotMatch(loadingTsx, /setEasing\('ease-out'\)/)

    assert.match(appCss, /\.pane\s*\{[^}]*border-radius:\s*var\(--card-radius\)/)
    assert.match(appCss, /\.pane\.focused\s*\{[^}]*var\(--accent\)/)
    assert.match(appCss, /\.divider\.held\s+\.pill\s*\{[^}]*background:\s*var\(--accent\)/)
    assert.match(appCss, /\.split-band\s*\{[^}]*border-radius:\s*var\(--radius-lg\)/)
    assert.match(appCss, /\.split-half\.carried\s*\{[^}]*var\(--accent\)/)
  })

  it('opens Ctrl+Tab MRU switcher with zero animation in a 14px --card-solid plate with 8px selected tab cards', () => {
    const switcherCss = read('src/ui/switcher/switcher.css')
    const switcherTsx = read('src/ui/switcher/Switcher.tsx')

    assert.match(switcherCss, /\.switcher\s*\{[^}]*animation:\s*none;[^}]*transition:\s*none/)
    assert.match(switcherCss, /\.switcher-panel\s*\{[^}]*border-radius:\s*var\(--radius-xl\);[^}]*background:\s*var\(--card-solid\);[^}]*var\(--shadow-lg\)/)
    assert.match(switcherCss, /\.switcher-chosen\s*\{[^}]*border-radius:\s*var\(--radius-md\);[^}]*var\(--accent\)/)
    assert.match(switcherCss, /\.sw-card\s*\{[^}]*border-radius:\s*var\(--radius-md\)/)
    assert.doesNotMatch(switcherTsx, /new Chase\(/)
    assert.doesNotMatch(switcherTsx, /behavior:\s*shown\s*\?\s*'smooth'/)
  })

  it('adapts narrow viewports without horizontal overflow and passes UI guardrails', () => {
    const appCss = read('src/ui/app.css')
    const tabbarCss = read('src/ui/tabbar/tabbar.css')
    const switcherCss = read('src/ui/switcher/switcher.css')
    const switcherTsx = read('src/ui/switcher/Switcher.tsx')

    assert.match(appCss, /\.card\s*\{[^}]*min-width:\s*0/)
    assert.match(tabbarCss, /\.strip-spring\s*\{[^}]*flex:\s*1\s+1\s+0;[^}]*min-width:\s*0/)
    assert.match(switcherCss, /\.switcher-panel\s*\{[^}]*max-width:\s*calc\(100vw\s*-\s*32px\)/)
    assert.doesNotMatch(switcherTsx, /Math\.max\(5,\s*Math\.min\(8/)
    assert.deepEqual(runChecks(), [])
  })

  it('routes Command Field Shortcuts action to oriel://settings/shortcuts inside Settings', () => {
    const suggestTs = read('src/main/field/suggest.ts')
    assert.match(suggestTs, /url:\s*'oriel:\/\/settings\/shortcuts'/)
    assert.match(suggestTs, /url:\s*'oriel:\/\/settings\/extensions'/)
    assert.doesNotMatch(suggestTs, /url:\s*'oriel:\/\/settings\.shortcuts'/)
  })

  it('gives PermissionsIndicator an accessible button trigger and unclipped shield viewBox', () => {
    const permTsx = read('src/ui/chrome/PermissionsIndicator.tsx')
    assert.match(permTsx, /<button[\s\S]*class="permissions-trigger"[\s\S]*aria-label="Site permissions"/)
    assert.match(permTsx, /aria-expanded=\{state\.permissionsPopover\}/)
    assert.match(permTsx, /viewBox="0 0 14 19"/)
  })
})
