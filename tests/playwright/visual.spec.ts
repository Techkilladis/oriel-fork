/**
 * Visual regression tests for the Oriel/Pane browser chrome.
 *
 * These tests launch the Electron app, take screenshots of the main window,
 * and compare against baseline images. Use --update-snapshots to regenerate
 * baselines.
 *
 * Run:
 *   npx playwright test visual          — run visual tests
 *   npx playwright test visual --debug  — interactive debugging
 *   npx playwright test visual --update-snapshots — regenerate baselines
 */

import { test, expect } from '@playwright/test'
import { launchOriel } from './helpers/electron-app'

/** What changes with the time of day: the New Tab's clock and date, the focus timer, how long ago a tab closed. */
const LIVE = '.nt-clock, .nt-date, .nt-recent-time, .fx-digits, .fx-span, .focus-digits, .fullscreen-clock'

test.describe('Visual Regression', () => {
  let app: Awaited<ReturnType<typeof launchOriel>>

  test.beforeEach(async () => {
    app = await launchOriel()
  })

  test.afterEach(async () => {
    await app.close()
  })

  test('chrome top bar with caption buttons', async () => {
    const page = await app.page()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const screenshot = await page.screenshot({ fullPage: false, animations: 'disabled', mask: [page.locator(LIVE)] })
    return expect(screenshot).toMatchSnapshot('chrome-topbar.png', {
      maxDiffPixels: 300,
    })
  })

  test('permissions indicator icon visible', async () => {
    const page = await app.page()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const screenshot = await page.screenshot({ fullPage: false, animations: 'disabled', mask: [page.locator(LIVE)] })
    return expect(screenshot).toMatchSnapshot('permissions-icon.png', {
      maxDiffPixels: 300,
    })
  })

  test('bookmark door visible', async () => {
    const page = await app.page()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const screenshot = await page.screenshot({ fullPage: false, animations: 'disabled', mask: [page.locator(LIVE)] })
    return expect(screenshot).toMatchSnapshot('bookmark-door.png', {
      maxDiffPixels: 300,
    })
  })

  test('settings door visible', async () => {
    const page = await app.page()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const screenshot = await page.screenshot({ fullPage: false, animations: 'disabled', mask: [page.locator(LIVE)] })
    return expect(screenshot).toMatchSnapshot('settings-door.png', {
      maxDiffPixels: 300,
    })
  })
})
