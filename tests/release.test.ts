import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { bumpPackageJsonPatch, bumpPatchVersion, hasSkipCi } from '../scripts/release-helpers.mjs'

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
})
