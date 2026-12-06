import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Increment the patch segment of a `major.minor.patch` semver string.
 * @param {string} version
 * @returns {string}
 */
export function bumpPatchVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version).trim())
  if (!match) {
    throw new Error(`Invalid semver version: ${version}`)
  }
  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3]) + 1
  return `${major}.${minor}.${patch}`
}

/**
 * Read a package.json file, increment its patch version, write it back, and return the new version.
 * @param {string} [packageJsonPath]
 * @returns {string}
 */
export function bumpPackageJsonPatch(packageJsonPath = 'package.json') {
  const raw = readFileSync(packageJsonPath, 'utf8')
  const pkg = JSON.parse(raw)
  const nextVersion = bumpPatchVersion(pkg.version)
  pkg.version = nextVersion
  const trailingNewline = raw.endsWith('\r\n') ? '\r\n' : '\n'
  writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + trailingNewline, 'utf8')
  return nextVersion
}

/**
 * Return true when a commit message contains `[skip ci]` (case-insensitive).
 * @param {string | null | undefined} commitMessage
 * @returns {boolean}
 */
export function hasSkipCi(commitMessage) {
  return typeof commitMessage === 'string' && commitMessage.toLowerCase().includes('[skip ci]')
}

export const UNRELEASED_TEMPLATE =
  '<!-- Write user-facing What\'s New notes for the next release here (e.g. ## New / ## Fixed with bullet points). -->\n'

const COMMIT_PREFIX_RE =
  /^\s*(?:[-*+]\s+)?(?:feat|fix|chore|docs|refactor|style|test|build|ci|perf|revert)(?:\([^)]+\))?!?:/im
const AUTHOR_HANDLE_RE = /(?:^|\s)@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\b/
const PR_REF_RE = /(?:^|[\s(])#(?:\d+|PR\b)/i

/**
 * Strip HTML comments from markdown text.
 * @param {string} content
 * @returns {string}
 */
function stripHtmlComments(content) {
  return content.replace(/<!--[\s\S]*?-->/g, '').trim()
}

/**
 * Validate that release-notes content is non-empty, user-facing, and free of commit/PR noise.
 * @param {string} content
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateReleaseNotes(content) {
  const errors = []
  const cleaned = stripHtmlComments(typeof content === 'string' ? content : '')
  const nonHeadingLines = cleaned
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0 && !/^#{1,6}\s+/.test(line))

  if (!cleaned || nonHeadingLines.length === 0) {
    errors.push('Release notes must not be empty.')
    return { ok: false, errors }
  }

  if (COMMIT_PREFIX_RE.test(cleaned)) {
    errors.push('Release notes must not contain raw conventional-commit prefixes (e.g. feat:, fix:, chore:).')
  }
  if (AUTHOR_HANDLE_RE.test(cleaned)) {
    errors.push('Release notes must not contain @author handles.')
  }
  if (PR_REF_RE.test(cleaned)) {
    errors.push('Release notes must not contain #PR or #123 pull-request references.')
  }

  return { ok: errors.length === 0, errors }
}

/**
 * Validate a release-notes file on disk.
 * @param {string} [filePath]
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateReleaseNotesFile(filePath = 'release-notes/unreleased.md') {
  if (!existsSync(filePath)) {
    return { ok: false, errors: [`Missing release-notes file: ${filePath}`] }
  }
  return validateReleaseNotes(readFileSync(filePath, 'utf8'))
}

/**
 * Promote `unreleased.md` into `v<version>.md` and reset `unreleased.md` to the empty template.
 * @param {{ version: string, releaseNotesDir?: string }} options
 * @returns {{ promoted: boolean, targetPath: string | null }}
 */
export function promoteUnreleasedNotes({ version, releaseNotesDir = 'release-notes' }) {
  const cleanVersion = String(version ?? '').trim().replace(/^v/, '')
  if (!/^\d+\.\d+\.\d+$/.test(cleanVersion)) {
    throw new Error(`Invalid semver version: ${version}`)
  }

  const unreleasedPath = path.join(releaseNotesDir, 'unreleased.md')
  if (!existsSync(unreleasedPath)) {
    return { promoted: false, targetPath: null }
  }

  const cleaned = stripHtmlComments(readFileSync(unreleasedPath, 'utf8'))
  if (!cleaned) {
    return { promoted: false, targetPath: null }
  }

  const targetPath = path.join(releaseNotesDir, `v${cleanVersion}.md`)
  writeFileSync(targetPath, `${cleaned}\n`, 'utf8')
  writeFileSync(unreleasedPath, UNRELEASED_TEMPLATE, 'utf8')
  return { promoted: true, targetPath }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
if (isMain) {
  const [command, arg, arg2] = process.argv.slice(2)
  if (command === 'bump') {
    console.log(bumpPackageJsonPatch(arg || 'package.json'))
  } else if (command === 'skip-ci') {
    process.exit(hasSkipCi(arg ?? '') ? 0 : 1)
  } else if (command === 'validate-notes') {
    const result = validateReleaseNotesFile(arg || 'release-notes/unreleased.md')
    if (!result.ok) {
      for (const err of result.errors) console.error(err)
      process.exit(1)
    }
    console.log('Release notes are valid.')
  } else if (command === 'promote-notes') {
    const result = promoteUnreleasedNotes({
      version: arg,
      releaseNotesDir: arg2 || 'release-notes',
    })
    console.log(result.promoted ? `Promoted release notes to ${result.targetPath}` : 'No unreleased notes to promote.')
  } else {
    console.error(
      'Usage: node scripts/release-helpers.mjs <bump [package.json]|skip-ci <message>|validate-notes [path]|promote-notes <version> [dir]>',
    )
    process.exit(2)
  }
}
