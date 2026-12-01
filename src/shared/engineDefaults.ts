// Pure search-engine defaults and resolution helpers (zero Electron deps).

export type EngineID =
  | 'google'
  | 'duckduckgo'
  | 'bing'
  | 'ecosia'
  | 'startpage'
  | 'kagi'
  | 'brave'
  | 'qwant'
  | 'custom'

export const DEFAULT_SEARCH_ENGINE: EngineID = 'duckduckgo'
export const DEFAULT_SEARCH_SUGGEST = false

/** Engine.swift: title, template, and where it suggests (EngineSuggest.swift). */
export const engineTable: Record<Exclude<EngineID, 'custom'>, { title: string; template: string; suggest: string }> = {
  google: { title: 'Google', template: 'https://www.google.com/search?q=%s', suggest: 'https://suggestqueries.google.com/complete/search?client=firefox&q=%s' },
  duckduckgo: { title: 'DuckDuckGo', template: 'https://duckduckgo.com/?q=%s', suggest: 'https://duckduckgo.com/ac/?q=%s&type=list' },
  bing: { title: 'Bing', template: 'https://www.bing.com/search?q=%s', suggest: 'https://www.bing.com/osjson.aspx?query=%s' },
  ecosia: { title: 'Ecosia', template: 'https://www.ecosia.org/search?q=%s', suggest: 'https://ac.ecosia.org/autocomplete?q=%s&type=list' },
  startpage: { title: 'Startpage', template: 'https://www.startpage.com/sp/search?query=%s', suggest: 'https://www.startpage.com/osuggestions?q=%s' },
  kagi: { title: 'Kagi', template: 'https://kagi.com/search?q=%s', suggest: 'https://kagi.com/api/autosuggest?q=%s' },
  brave: { title: 'Brave Search', template: 'https://search.brave.com/search?q=%s', suggest: 'https://search.brave.com/api/suggest?q=%s' },
  qwant: { title: 'Qwant', template: 'https://www.qwant.com/?q=%s', suggest: 'https://api.qwant.com/api/suggest/?q=%s&client=opensearch' },
}

export const engineTitles: [EngineID, string][] = [
  ...(Object.entries(engineTable) as [Exclude<EngineID, 'custom'>, { title: string }][]).map(([k, v]) => [k, v.title] as [EngineID, string]),
  ['custom', 'Custom'],
]

/** A template's host, the same whatever the words (Engine.host). */
export function templateHost(template: string): string | null {
  const t = template.trim()
  if (!t.includes('%s')) return null
  try {
    const a = new URL(t.replaceAll('%s', 'a'))
    const b = new URL(t.replaceAll('%s', 'b'))
    if (a.protocol !== 'http:' && a.protocol !== 'https:') return null
    if (!a.hostname || a.hostname !== b.hostname) return null
    return a.hostname.toLowerCase()
  } catch { return null }
}

export function bareHost(template: string): string | null {
  const host = templateHost(template)
  return host ? host.replace(/^www\./, '') : null
}

/** A custom engine as people bring it: {searchTerms}, or without https://. */
export function written(template: string): string {
  let text = (template ?? '').trim().replaceAll('{searchTerms}', '%s')
  if (text && !text.includes('://')) text = 'https://' + text
  return text
}

export function resolveEngineID(id: string | undefined | null): EngineID {
  return (id && (id in engineTable || id === 'custom') ? id : DEFAULT_SEARCH_ENGINE) as EngineID
}

export function resolveEngineTemplate(id: EngineID, custom: string): string {
  if (id === 'custom') {
    const t = written(custom)
    return templateHost(t) ? t : engineTable.duckduckgo.template
  }
  return engineTable[id]?.template ?? engineTable.duckduckgo.template
}

export function resolveEngineName(id: EngineID, custom: string): string {
  if (id === 'custom') return bareHost(written(custom)) ?? engineTable.duckduckgo.title
  return engineTable[id]?.title ?? engineTable.duckduckgo.title
}
