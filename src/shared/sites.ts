// What a bookmark is called and drawn as, wherever bookmarks show as tiles
// (the New Tab's Home grid first; the bar and sidebar can follow): a short
// name and a one-colour brand mark, so youtube.com is "YouTube" and not
// "(2824) YouTube", whatever title the page had when it was saved.
//
// A name you gave the bookmark yourself (Rename sets `named`) wins. Then the
// known sites below, the most specific match first (music.youtube.com before
// youtube.com, docs.google.com/spreadsheets before docs.google.com). Then
// the address's own name: docs.python.org is "Python", my-site.dev "My Site".
// A site with no mark is drawn as its name's first letter.
// The marks themselves are in siteIcons.ts; only their keys are named here.

import type { GlyphKey } from './siteIcons'

/** The Home grid's tiles at most: three rows of six (src/main/tabs/home.ts). */
export const HOME_TILES_MAX = 18

interface Known { host: string; path?: string; name: string; glyph?: GlyphKey }

const KNOWN: Known[] = [
  // Google
  { host: 'google.com', name: 'Google', glyph: 'google' },
  { host: 'google.co.in', name: 'Google', glyph: 'google' },
  { host: 'google.co.uk', name: 'Google', glyph: 'google' },
  { host: 'google.com', path: '/maps', name: 'Maps', glyph: 'googlemaps' },
  { host: 'maps.google.com', name: 'Maps', glyph: 'googlemaps' },
  { host: 'mail.google.com', name: 'Gmail', glyph: 'gmail' },
  { host: 'calendar.google.com', name: 'Calendar', glyph: 'googlecalendar' },
  { host: 'drive.google.com', name: 'Drive', glyph: 'googledrive' },
  { host: 'docs.google.com', name: 'Docs', glyph: 'googledocs' },
  { host: 'docs.google.com', path: '/document', name: 'Docs', glyph: 'googledocs' },
  { host: 'docs.google.com', path: '/spreadsheets', name: 'Sheets', glyph: 'googlesheets' },
  { host: 'docs.google.com', path: '/presentation', name: 'Slides', glyph: 'googleslides' },
  { host: 'docs.google.com', path: '/forms', name: 'Forms' },
  { host: 'sheets.google.com', name: 'Sheets', glyph: 'googlesheets' },
  { host: 'slides.google.com', name: 'Slides', glyph: 'googleslides' },
  { host: 'meet.google.com', name: 'Meet', glyph: 'googlemeet' },
  { host: 'photos.google.com', name: 'Photos', glyph: 'googlephotos' },
  { host: 'colab.research.google.com', name: 'Colab', glyph: 'googlecolab' },
  { host: 'colab.google', name: 'Colab', glyph: 'googlecolab' },
  { host: 'gemini.google.com', name: 'Gemini', glyph: 'googlegemini' },
  { host: 'bard.google.com', name: 'Gemini', glyph: 'googlegemini' },
  { host: 'keep.google.com', name: 'Keep', glyph: 'googlekeep' },
  { host: 'translate.google.com', name: 'Translate', glyph: 'googletranslate' },
  // video and music
  { host: 'youtube.com', name: 'YouTube', glyph: 'youtube' },
  { host: 'youtu.be', name: 'YouTube', glyph: 'youtube' },
  { host: 'music.youtube.com', name: 'YouTube Music', glyph: 'youtubemusic' },
  { host: 'netflix.com', name: 'Netflix', glyph: 'netflix' },
  { host: 'primevideo.com', name: 'Prime Video' },
  { host: 'spotify.com', name: 'Spotify', glyph: 'spotify' },
  { host: 'twitch.tv', name: 'Twitch', glyph: 'twitch' },
  { host: 'disneyplus.com', name: 'Disney+' },
  { host: 'hotstar.com', name: 'Hotstar' },
  // AI
  { host: 'chatgpt.com', name: 'ChatGPT', glyph: 'openai' },
  { host: 'chat.openai.com', name: 'ChatGPT', glyph: 'openai' },
  { host: 'openai.com', name: 'OpenAI', glyph: 'openai' },
  { host: 'claude.ai', name: 'Claude', glyph: 'claude' },
  { host: 'perplexity.ai', name: 'Perplexity', glyph: 'perplexity' },
  { host: 'copilot.microsoft.com', name: 'Copilot' },
  { host: 'huggingface.co', name: 'Hugging Face', glyph: 'huggingface' },
  // code
  { host: 'github.com', name: 'GitHub', glyph: 'github' },
  { host: 'github.com', path: '/copilot', name: 'Copilot', glyph: 'githubcopilot' },
  { host: 'gitlab.com', name: 'GitLab', glyph: 'gitlab' },
  { host: 'bitbucket.org', name: 'Bitbucket', glyph: 'bitbucket' },
  { host: 'stackoverflow.com', name: 'Stack Overflow', glyph: 'stackoverflow' },
  { host: 'leetcode.com', name: 'LeetCode', glyph: 'leetcode' },
  { host: 'codeforces.com', name: 'Codeforces', glyph: 'codeforces' },
  { host: 'codechef.com', name: 'CodeChef', glyph: 'codechef' },
  { host: 'hackerrank.com', name: 'HackerRank', glyph: 'hackerrank' },
  { host: 'geeksforgeeks.org', name: 'GeeksforGeeks', glyph: 'geeksforgeeks' },
  { host: 'vercel.com', name: 'Vercel', glyph: 'vercel' },
  { host: 'netlify.com', name: 'Netlify', glyph: 'netlify' },
  { host: 'npmjs.com', name: 'npm', glyph: 'npm' },
  { host: 'developer.mozilla.org', name: 'MDN', glyph: 'mdnwebdocs' },
  { host: 'replit.com', name: 'Replit', glyph: 'replit' },
  { host: 'kaggle.com', name: 'Kaggle', glyph: 'kaggle' },
  { host: 'dev.to', name: 'DEV', glyph: 'devdotto' },
  // social and chat
  { host: 'whatsapp.com', name: 'WhatsApp', glyph: 'whatsapp' },
  { host: 'telegram.org', name: 'Telegram', glyph: 'telegram' },
  { host: 't.me', name: 'Telegram', glyph: 'telegram' },
  { host: 'discord.com', name: 'Discord', glyph: 'discord' },
  { host: 'reddit.com', name: 'Reddit', glyph: 'reddit' },
  { host: 'x.com', name: 'X', glyph: 'x' },
  { host: 'twitter.com', name: 'X', glyph: 'x' },
  { host: 'instagram.com', name: 'Instagram', glyph: 'instagram' },
  { host: 'facebook.com', name: 'Facebook', glyph: 'facebook' },
  { host: 'threads.net', name: 'Threads', glyph: 'threads' },
  { host: 'threads.com', name: 'Threads', glyph: 'threads' },
  { host: 'linkedin.com', name: 'LinkedIn', glyph: 'linkedin' },
  { host: 'pinterest.com', name: 'Pinterest', glyph: 'pinterest' },
  { host: 'quora.com', name: 'Quora', glyph: 'quora' },
  // work
  { host: 'notion.so', name: 'Notion', glyph: 'notion' },
  { host: 'notion.com', name: 'Notion', glyph: 'notion' },
  { host: 'obsidian.md', name: 'Obsidian', glyph: 'obsidian' },
  { host: 'figma.com', name: 'Figma', glyph: 'figma' },
  { host: 'slack.com', name: 'Slack', glyph: 'slack' },
  { host: 'trello.com', name: 'Trello', glyph: 'trello' },
  { host: 'linear.app', name: 'Linear', glyph: 'linear' },
  { host: 'atlassian.net', path: '/jira', name: 'Jira', glyph: 'jira' },
  { host: 'atlassian.net', path: '/browse', name: 'Jira', glyph: 'jira' },
  { host: 'canva.com', name: 'Canva', glyph: 'canva' },
  { host: 'zoom.us', name: 'Zoom', glyph: 'zoom' },
  { host: 'outlook.live.com', name: 'Outlook' },
  { host: 'outlook.office.com', name: 'Outlook' },
  { host: 'teams.microsoft.com', name: 'Teams' },
  { host: 'teams.live.com', name: 'Teams' },
  { host: 'dropbox.com', name: 'Dropbox', glyph: 'dropbox' },
  { host: 'proton.me', name: 'Proton', glyph: 'proton' },
  { host: 'mail.proton.me', name: 'Proton Mail', glyph: 'proton' },
  // learning, reading, shopping, searching
  { host: 'coursera.org', name: 'Coursera', glyph: 'coursera' },
  { host: 'udemy.com', name: 'Udemy', glyph: 'udemy' },
  { host: 'wikipedia.org', name: 'Wikipedia', glyph: 'wikipedia' },
  { host: 'medium.com', name: 'Medium', glyph: 'medium' },
  { host: 'chess.com', name: 'Chess.com', glyph: 'chessdotcom' },
  { host: 'amazon.com', name: 'Amazon', glyph: 'amazon' },
  { host: 'amazon.in', name: 'Amazon', glyph: 'amazon' },
  { host: 'amazon.co.uk', name: 'Amazon', glyph: 'amazon' },
  { host: 'amazon.de', name: 'Amazon', glyph: 'amazon' },
  { host: 'flipkart.com', name: 'Flipkart', glyph: 'flipkart' },
  { host: 'duckduckgo.com', name: 'DuckDuckGo', glyph: 'duckduckgo' },
  { host: 'bing.com', name: 'Bing' },
  // VIT
  { host: 'vtop.vit.ac.in', name: 'VTOP' },
  { host: 'vtopcc.vit.ac.in', name: 'VTOP' },
]

// Most specific first: the longer host, then the longer path.
const BY_SPECIFICITY = [...KNOWN].sort((a, b) => b.host.length - a.host.length || (b.path?.length ?? 0) - (a.path?.length ?? 0))

/** Labels that say nothing about the site: app.example.com is "Example". */
const GENERIC = new Set(['www', 'www2', 'm', 'mobile', 'app', 'apps', 'my', 'web', 'portal', 'login', 'auth', 'account', 'accounts',
  'home', 'dashboard', 'docs', 'doc', 'blog', 'en', 'wiki', 'api', 'console', 'admin', 'secure'])

/** Second-level labels under a country's code: vit.ac.in, bbc.co.uk. */
const SECOND_LEVEL = new Set(['co', 'com', 'ac', 'org', 'net', 'gov', 'edu', 'gv', 'ne', 'or', 'nic', 'res'])

export interface SiteIdentity {
  /** The tile's one-line label. */
  name: string
  /** The brand mark's key in SITE_GLYPHS (siteIcons.ts), or null for a letter. */
  glyph: GlyphKey | null
  /** The first letter of the name, for a site with no mark. */
  letter: string
}

/** A mark's brand colour for hover, where it reads on each look's plate;
 * absent where it would not (GitHub's near-black on dark, a pale yellow on light). */
export interface Brand { light?: string; dark?: string }

function known(u: URL): Known | undefined {
  const host = u.hostname.toLowerCase()
  const path = u.pathname.toLowerCase()
  return BY_SPECIFICITY.find(k =>
    (host === k.host || host.endsWith('.' + k.host)) &&
    (!k.path || path === k.path || path.startsWith(k.path + '/')))
}

function words(label: string): string {
  return label.split(/[-_]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ')
}

/** The address's own name: the leftmost label that isn't generic or the suffix. */
export function addressName(u: URL): string {
  const host = u.hostname.toLowerCase()
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.startsWith('[')) return u.host
  const labels = host.split('.')
  labels.pop()
  if (labels.length >= 2 && SECOND_LEVEL.has(labels[labels.length - 1])) labels.pop()
  const label = labels.find(l => !GENERIC.has(l)) ?? labels[labels.length - 1] ?? host
  return words(label)
}

function luminance(hex: string): number {
  const c = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** The plates the mark sits on: --raised in light, the lighter of the dark
 * looks' --raised (graphite) in dark, so it reads on both dark palettes. */
const PLATE = { light: 'F4F4F5', dark: '27272B' }

export function brandFor(hex: string): Brand {
  const out: Brand = {}
  if (contrast(hex, PLATE.light) >= 3) out.light = '#' + hex
  if (contrast(hex, PLATE.dark) >= 3) out.dark = '#' + hex
  return out
}

export function siteIdentity(url: string, title = '', named = false): SiteIdentity {
  let u: URL | null = null
  try { u = new URL(url) } catch {}
  const web = u && (u.protocol === 'http:' || u.protocol === 'https:') ? u : null
  const k = web ? known(web) : undefined
  const name = (named && title.trim()) || k?.name || (web ? addressName(web) : title.trim() || url)
  return {
    name,
    glyph: k?.glyph ?? null,
    letter: ([...name.replace(/^[^\p{L}\p{N}]+/u, '')][0] ?? '?').toUpperCase(),
  }
}
