import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { defaults } from '../src/shared/prefs.ts'
import { STRIP, revealRegion } from '../src/main/window/edgesCore.ts'
import { runChecks } from '../scripts/check-ui.mjs'

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

describe('Browser Shell defaults & Reveal geometry', () => {
  it('defaults sidebar.width to 240px on the 4px grid', () => {
    assert.equal(defaults['sidebar.width'], 240)
    const storeTs = read('src/ui/lib/store.ts')
    assert.match(storeTs, /sidebar:\s*\{[^}]*width:\s*240\b/)
    const sidebarTsx = read('src/ui/sidebar/Sidebar.tsx')
    assert.match(sidebarTsx, /do:\s*'sidebar\.resize',\s*width:\s*240\b/)
  })

  it('keeps revealRegion bounded inside visual bounds across normal and narrow widths', () => {
    const r = revealRegion({ x: 40, y: 30, width: 480, height: 420 }, { x: 0, y: 0, width: 560, height: 500 }, 0)
    assert.deepEqual(r, { x: 40, y: 30, width: 480, height: STRIP + 12 })
  })
})

describe('Browser Shell Sunlit Study (Linen & Stone) Contracts', () => {
  it('aligns Sidebar with 32px helm buttons, 8px rows/pins, --accent live dots, --card-solid active pill, and 12px page card', () => {
    const tokensCss = read('src/shared/tokens.css')
    const sidebarCss = read('src/ui/sidebar/sidebar.css')
    const rowTsx = read('src/ui/sidebar/Row.tsx')
    const pinsTsx = read('src/ui/sidebar/Pins.tsx')
    const tilesTsx = read('src/ui/sidebar/Tiles.tsx')
    const sidebarTsx = read('src/ui/sidebar/Sidebar.tsx')

    assert.match(tokensCss, /--side-default:\s*240px\b/)
    assert.match(tokensCss, /--card-radius:\s*var\(--radius-lg\)/)

    // 32px helm buttons with 8px radius
    assert.match(sidebarCss, /\.helm\s+\.door\s*\{[^}]*width:\s*32px;[^}]*height:\s*32px;[^}]*border-radius:\s*var\(--radius-md\)/)

    // Active row pill uses --card-solid and --hairline, tab-dot uses --accent when live
    assert.match(sidebarCss, /\.row\.live\s+\.ground\s*\{[^}]*background:\s*var\(--card-solid\)/)
    assert.match(sidebarCss, /\.live-pill\s*\{[^}]*background:\s*var\(--card-solid\)/)
    assert.match(sidebarCss, /\.tab-dot\s*\{[^}]*border-radius:\s*50%/)
    assert.match(sidebarCss, /\.(?:row\.live|strip-tab\.live)\s+[^{]*\.tab-dot\s*\{[^}]*background:\s*var\(--accent\)/)
    assert.match(rowTsx, /class="tab-dot"/)

    // 8px pinned tiles and icons-only tiles
    assert.doesNotMatch(pinsTsx, /\*\s*9\s*\/\s*34/)
    assert.match(pinsTsx, /\*\s*8\s*\/\s*34|var\(--radius-md\)/)
    assert.match(tilesTsx, /'--r':\s*'var\(--radius-md\)'/)
    assert.match(sidebarCss, /\.tile\s+\.ground\s*\{[^}]*border-radius:\s*var\(--radius-md\)/)
    assert.doesNotMatch(sidebarTsx, /'9px'/)
  })

  it('unifies Folded Drawer, Top Tab Strip, and Top-Edge Reveal Bar with translucent material, concentric radii, 14px reveal plate, and tabular-nums FullscreenClock', () => {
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

    // 14px (--radius-xl) reveal plate + FullscreenClock in Reveal Bar with tabular-nums
    assert.match(appCss, /\.reveal-strip\s*\{[^}]*border-radius:[^;]*var\(--radius-xl\)/)
    assert.match(footTsx, /export\s+function\s+FullscreenClock/)
    assert.match(registerTsx, /FullscreenClock/)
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
})
