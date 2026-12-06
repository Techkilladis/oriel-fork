import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  bumpPackageJsonPatch,
  bumpPatchVersion,
  hasSkipCi,
  promoteUnreleasedNotes,
  UNRELEASED_TEMPLATE,
  validateReleaseNotes,
  validateReleaseNotesFile,
} from '../scripts/release-helpers.mjs'

describe('release helpers', () => {
  it('increments the patch segment of a semver version', () => {
    assert.equal(bumpPatchVersion('0.1.38'), '0.1.39')
    assert.equal(bumpPatchVersion('1.2.9'), '1.2.10')
    assert.equal(bumpPatchVersion('0.0.0'), '0.0.1')
    assert.throws(() => bumpPatchVersion('1.2'), /Invalid semver/)
    assert.throws(() => bumpPatchVersion('not-a-version'), /Invalid semver/)
  })

  it('bumps the patch version in a package.json file and returns the new version', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'pane-release-test-'))
    try {
      const pkgPath = path.join(dir, 'package.json')
      writeFileSync(
        pkgPath,
        JSON.stringify({ name: 'pane', version: '0.1.38', private: true }, null, 2) + '\n',
        'utf8',
      )

      const nextVersion = bumpPackageJsonPatch(pkgPath)
      assert.equal(nextVersion, '0.1.39')

      const updated = JSON.parse(readFileSync(pkgPath, 'utf8'))
      assert.equal(updated.version, '0.1.39')
      assert.equal(updated.name, 'pane')
      assert.equal(updated.private, true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('detects [skip ci] in commit messages and allows normal commits', () => {
    assert.equal(hasSkipCi('chore: bump version to v0.1.39 [skip ci]'), true)
    assert.equal(hasSkipCi('[skip ci]'), true)
    assert.equal(hasSkipCi('fix: something\n\n[SKIP CI]'), true)
    assert.equal(hasSkipCi('feat: add differential updates'), false)
    assert.equal(hasSkipCi(''), false)
    assert.equal(hasSkipCi(null), false)
    assert.equal(hasSkipCi(undefined), false)
  })

  it('accepts valid enterprise user-facing release notes', () => {
    const valid = [
      '## New',
      '',
      '- **Consent-first updates.** Pane now asks before downloading updates and lets you restart when ready.',
      '',
      '## Fixed',
      '',
      '- **Hourly update checks.** Background checks now run reliably every hour while Pane stays open.',
    ].join('\n')

    const result = validateReleaseNotes(valid)
    assert.equal(result.ok, true)
    assert.deepEqual(result.errors, [])
  })

  it('rejects empty, comment-only, and missing release notes', () => {
    assert.equal(validateReleaseNotes('').ok, false)
    assert.equal(validateReleaseNotes('   \n  ').ok, false)
    assert.equal(
      validateReleaseNotes('<!-- Write user-facing notes here -->\n').ok,
      false,
    )
    assert.equal(validateReleaseNotes('## New\n\n').ok, false)

    const dir = mkdtempSync(path.join(os.tmpdir(), 'pane-notes-missing-'))
    try {
      const missingResult = validateReleaseNotesFile(path.join(dir, 'unreleased.md'))
      assert.equal(missingResult.ok, false)
      assert.ok(missingResult.errors.some(e => /missing/i.test(e)))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('rejects commit-log-style noise (feat:, fix:, chore:, @author, #PR)', () => {
    const cases = [
      '- feat: add consent dialog',
      'fix(updater): periodic check timer',
      '- chore: bump dependencies',
      '- **Faster startup.** Improved launch speed by @Techkilladis.',
      '- **Cleaner New Tab.** Simplified the dock (#42).',
      '- **Cleaner New Tab.** Simplified the dock #PR',
    ]

    for (const sample of cases) {
      const result = validateReleaseNotes(sample)
      assert.equal(result.ok, false, `Expected rejection for: ${sample}`)
      assert.ok(result.errors.length > 0, `Expected errors for: ${sample}`)
    }
  })

  it('promotes unreleased.md into v<version>.md and resets unreleased.md', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'pane-promote-test-'))
    try {
      const unreleasedPath = path.join(dir, 'unreleased.md')
      writeFileSync(
        unreleasedPath,
        `${UNRELEASED_TEMPLATE}## New\n\n- **Consent-first updates.** Pane asks before downloading updates.\n`,
        'utf8',
      )

      const result = promoteUnreleasedNotes({ version: '0.1.50', releaseNotesDir: dir })
      assert.equal(result.promoted, true)
      assert.equal(result.targetPath, path.join(dir, 'v0.1.50.md'))

      const versioned = readFileSync(path.join(dir, 'v0.1.50.md'), 'utf8')
      assert.equal(
        versioned,
        '## New\n\n- **Consent-first updates.** Pane asks before downloading updates.\n',
      )

      const reset = readFileSync(unreleasedPath, 'utf8')
      assert.equal(reset, UNRELEASED_TEMPLATE)
      assert.equal(validateReleaseNotes(reset).ok, false)

      const second = promoteUnreleasedNotes({ version: '0.1.51', releaseNotesDir: dir })
      assert.equal(second.promoted, false)
      assert.equal(second.targetPath, null)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
