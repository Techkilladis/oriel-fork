import { readFileSync, writeFileSync } from 'node:fs'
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

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
if (isMain) {
  const [command, arg] = process.argv.slice(2)
  if (command === 'bump') {
    console.log(bumpPackageJsonPatch(arg || 'package.json'))
  } else if (command === 'skip-ci') {
    process.exit(hasSkipCi(arg ?? '') ? 0 : 1)
  } else {
    console.error('Usage: node scripts/release-helpers.mjs <bump [package.json]|skip-ci <message>>')
    process.exit(2)
  }
}
