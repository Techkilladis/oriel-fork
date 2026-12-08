export const PALETTES = new Set(['linen', 'mist', 'cedar', 'vellum'])

export interface ThemeRoot {
  dataset: Record<string, string | undefined>
  classList: { add(name: string): void; remove(name: string): void }
  readonly offsetHeight: number
}

/** Resolves a look preference (`'light' | 'dark' | 'system'`) against system polarity. */
export function resolveLook(rawLook: unknown, systemDark: boolean): 'light' | 'dark' {
  if (rawLook === 'light' || rawLook === 'dark') return rawLook
  return systemDark ? 'dark' : 'light'
}

/** Applies `data-look` and `data-palette` to a document root with 1-frame `.theme-switching` suppression on live changes. */
export function syncRootTheme(
  look: string,
  rawPalette: unknown,
  root: ThemeRoot = document.documentElement,
  raf: (cb: () => void) => unknown = requestAnimationFrame,
): void {
  const palette = typeof rawPalette === 'string' && PALETTES.has(rawPalette) ? rawPalette : 'linen'
  const changed = root.dataset.look !== look || root.dataset.palette !== palette
  if (changed && root.dataset.look) {
    root.classList.add('theme-switching')
    root.dataset.look = look
    root.dataset.palette = palette
    void root.offsetHeight
    raf(() => root.classList.remove('theme-switching'))
  } else {
    root.dataset.look = look
    root.dataset.palette = palette
  }
}
