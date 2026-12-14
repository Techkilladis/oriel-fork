/**
 * Helper module for launching and controlling the Oriel/Pane Electron app
 * from Playwright visual tests.
 *
 * The Electron app is launched with --remote-debugging-port so Playwright
 * can connect via CDP and take screenshots of the native window.
 */

import { spawn, type ChildProcess } from 'node:child_process'
import * as path from 'node:path'
import * as fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium, type BrowserContext, type Page } from '@playwright/test'

const ROOT = process.cwd()
const DEBUG_PORT = 9222

export interface OrielApp {
  process: ChildProcess
  context: BrowserContext
  page(): Promise<Page>
  /** Wait for the UI to be fully rendered (chrome top-strip in DOM). */
  waitForUI(): Promise<void>
  screenshot(name: string): Promise<string>
  close(): Promise<void>
}

/**
 * Build the project, launch Electron with remote debugging,
 * and connect via CDP.
 */
export async function launchOriel(): Promise<OrielApp> {
  // 1. Build UI
  await buildUI()

  // 2. Launch Electron with remote debugging port
  // Use electron.exe directly (avoids .cmd quoting issues with spaces in paths)
  const env = { ...process.env, SEARCH_PROBE: '1', SEARCH_SHOW: '0' }
  // IDE terminals (VS Code, Antigravity, Cursor) set ELECTRON_RUN_AS_NODE=1,
  // which makes electron.exe reject --remote-debugging-port.
  delete env.ELECTRON_RUN_AS_NODE
  const electronExe = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')

  // Disable GPU for deterministic rendering in visual tests
  const proc = spawn(electronExe, [
    '--remote-debugging-port=' + DEBUG_PORT,
    '--disable-gpu',
    '--disable-software-rasterizer',
    '.',
  ], {
    cwd: ROOT,
    env,
    stdio: 'pipe',
  })

  proc.stderr?.on('data', d => {
    const line = d.toString().trim()
    if (line && !line.includes('[blocker]')) console.debug('[oriel]', line)
  })

  // 3. Wait for debug port
  await waitForPort(DEBUG_PORT, 45_000)

  // 4. Connect via CDP
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`, {
    timeout: 15_000,
  })

  // 5. Find the app's browser context (skip DevTools targets)
  let appContext: BrowserContext | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    await new Promise(r => setTimeout(r, 1500 * (attempt + 1)))
    const contexts = browser.contexts()
    for (const ctx of contexts) {
      // eslint-disable-next-line @typescript-eslint/await-thenable
      const pages = await ctx.pages()
      if (pages.length > 0) {
        const firstUrl = pages[0].url()
        // Skip chrome:// URLs (DevTools internals)
        if (!firstUrl.startsWith('chrome://')) {
          appContext = ctx
          break
        }
      }
    }
    if (appContext) break
  }

  if (!appContext) {
    browser.close().catch(() => {})
    proc.kill()
    throw new Error('Playwright: could not find an Oriel browser window via CDP')
  }

  // Track whether UI has been waited on (lazy-init to avoid blocking launch)
  let uiReady = false

  const getPage = async (): Promise<Page> => {
    // eslint-disable-next-line @typescript-eslint/await-thenable
    const pages = await appContext!.pages()
    if (pages.length === 0) throw new Error('No pages available')
    // Prefer the chrome root (has .top-strip, doors, etc.) over overlay
    const chromePage = pages.find(p => p.url().includes('root=chrome'))
    return chromePage ?? pages[0]
  }

  const waitForUIImpl = async (): Promise<void> => {
    // eslint-disable-next-line @typescript-eslint/await-thenable
    const page = await getPage()
    console.debug('[oriel] waiting for UI, page URL:', page.url())
    // Wait for the top-strip element to appear in the DOM using polling evaluate
    const start = Date.now()
    while (Date.now() - start < 30000) {
      const hasStrip = await page.evaluate(() => !!document.querySelector('.top-strip'))
      if (hasStrip) {
        console.debug('[oriel] UI ready')
        return
      }
      await new Promise(r => setTimeout(r, 500))
    }
    console.debug('[oriel] polling timeout, falling back to waitForSelector')
    // Final fallback: use waitForSelector with state:attached
    await page.waitForSelector('.top-strip', { state: 'attached', timeout: 5000 })
  }

  return {
    process: proc,
    context: appContext,
    page: async () => {
      const page = await getPage()
      // On first call, also wait for UI to be rendered
      if (!uiReady) {
        uiReady = true
        await waitForUIImpl()
      }
      return page
    },
    waitForUI: async () => {
      if (!uiReady) {
        uiReady = true
        await waitForUIImpl()
      }
    },
    screenshot: async (name) => {
      const page = await this.page()
      const buf = await page.screenshot({ type: 'png', fullPage: false }) as Buffer
      const dir = path.join(ROOT, 'tests', 'playwright', 'screenshots', 'actual')
      fs.mkdirSync(dir, { recursive: true })
      const filePath = path.join(dir, `${name}.png`)
      fs.writeFileSync(filePath, buf)
      return filePath
    },
    close: async () => {
      try { proc.kill('SIGTERM') } catch {}
      try { await browser.close() } catch {}
      await new Promise(r => setTimeout(r, 1500))
      try { proc.kill() } catch {}
    },
  }
}

async function buildUI(): Promise<void> {
  const { build } = await import('esbuild')
  const { build: viteBuild } = await import('vite')
  const { cp } = await import('node:fs/promises')

  const lean = { sourcemap: true, logLevel: 'error' as const }

  await build({
    ...lean, bundle: true, platform: 'node', target: 'node24',
    entryPoints: { index: 'src/main/index.ts' },
    outdir: 'out/main', format: 'esm',
    external: ['electron', 'koffi', 'electron-chrome-extensions', 'electron-chrome-web-store'],
    alias: { 'tldts-experimental': 'tldts' },
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  })

  await build({
    ...lean, bundle: true, platform: 'node', target: 'node24',
    entryPoints: { ui: 'src/preload/ui.ts', page: 'src/preload/page.ts' },
    outdir: 'out/preload', format: 'cjs',
    outExtension: { '.js': '.cjs' }, external: ['electron'],
  })

  await build({
    ...lean, bundle: true, platform: 'node', target: 'node24', sourcemap: false,
    entryPoints: { 'blocker-worker': 'src/main/pages/blocker/worker.ts' },
    outdir: 'out/main', format: 'cjs', outExtension: { '.js': '.cjs' },
  })

  await viteBuild({
    configFile: 'vite.config.ts', logLevel: 'error', command: 'build',
  })

  await cp('src/ui/public', 'out/ui', { recursive: true }).catch(() => {})
}

async function waitForPort(port: number, timeoutMs: number): Promise<void> {
  const { Socket } = await import('node:net')
  return new Promise((resolve, reject) => {
    const start = Date.now()
    const timer = setInterval(() => {
      if (Date.now() - start > timeoutMs) {
        clearInterval(timer)
        reject(new Error(`Debug port ${port} did not open within ${timeoutMs}ms`))
        return
      }
      const s = new Socket()
      s.setTimeout(300)
      s.on('connect', () => { s.destroy(); clearInterval(timer); resolve() })
      s.on('error', () => s.destroy())
      s.connect(port, '127.0.0.1')
    }, 500)
  })
}
