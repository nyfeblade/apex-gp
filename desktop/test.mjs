import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { options, filename } from './tools.mjs'
import policy from './app/policy.cjs'

const fixture = '<title>Apex GP</title><span>Original teams</span><script>console.log(1)</script>'

test('Only the game and circuit fragments can navigate', () => {
  for (const hash of ['', '#0', '#1', '#2', '#3', '#4', '#5','#story-0','#story-5']) assert.ok(policy.isGame(policy.gameURL + hash))
  for (const url of ['https://game/', 'apex://game.evil/', 'apex://game/app', 'apex://game/#6','apex://game/#story-6',
    'file:///game.html', 'blob:https://game/1', 'apex://user@game/', 'apex://game/?foo']) {
    assert.equal(policy.allowResource(url), false)
  }
  for (const url of ['data:image/webp;base64,xyz', 'blob:apex://game/1']) {
    assert.ok(policy.allowResource(url))
    assert.equal(policy.isGame(url), false)
  }
  const csp = policy.headersFor(fixture)['Content-Security-Policy']
  assert.match(csp, /script-src 'sha256-/)
  assert.match(csp, /default-src 'none'/)
})

test('Only a video-only main frame request can prompt', () => {
  const d = { requestingUrl: 'apex://game/#2', isMainFrame: true, mediaTypes: ['video'] }
  assert.ok(policy.cameraRequest('media', d))
  for (const permission of ['display-capture', 'hid', 'notifications', 'fileSystem', 'geolocation']) {
    assert.equal(policy.cameraRequest(permission, d), false)
  }
  for (const patch of [{ mediaTypes: [] }, { mediaTypes: ['audio'] }, { mediaTypes: ['video', 'audio'] },
    { mediaTypes: null }, { isMainFrame: false }, { requestingUrl: 'https://game/' }]) {
    assert.equal(policy.cameraRequest('media', { ...d, ...patch }), false)
  }
})

test('Packaging targets, camera purpose and lock versions agree', () => {
  const lock = JSON.parse(readFileSync(new URL('./package-lock.json', import.meta.url)))
  for (const platform of ['darwin', 'win32']) for (const arch of ['arm64', 'x64']) {
    const opts = options('fake', 'dist', platform, arch)
    assert.equal(opts.arch, arch)
    assert.equal(opts.platform, platform)
    assert.equal(opts.electronVersion, lock.packages['node_modules/electron'].version)
    assert.match(opts.extendInfo.NSCameraUsageDescription, /steering/)
    assert.equal(opts.overwrite, false)
  }
  assert.throws(() => options('.', '.', 'unsupported', 'x64'))
})

test('Staging rejects renamed editions and packages only the runtime files', async t => {
  const base = mkdtempSync(join(tmpdir(), 'apex-test-'))
  t.after(() => rmSync(base, { force: true, recursive: true }))
  const dir = join(base, 'desktop'), app = join(dir, 'app'), output = join(base, 'output')
  mkdirSync(app, { recursive: true })
  mkdirSync(output)
  for (const path of ['tools.mjs', 'package.json', 'app/main.cjs', 'app/policy.cjs', 'app/package.json']) {
    cpSync(join(import.meta.dirname, path), join(dir, path))
  }
  const exec = (...args) => spawnSync(process.execPath, ['tools.mjs', ...args], { cwd: dir, encoding: 'utf8' }).status
  assert.notEqual(exec('check'), 0)
  writeFileSync(join(base, filename), fixture)
  assert.equal(exec('stage'), 0)
  assert.equal(exec('check'), 0)
  writeFileSync(join(base, filename), fixture.replace('Original teams', '2025 liveries'))
  assert.notEqual(exec('stage'), 0)
  assert.notEqual(exec('stage', '--file', '../Apex GP.html'), 0)
  assert.equal(readFileSync(join(app, 'game.html'), 'utf8'), fixture)
  writeFileSync(join(output, filename), fixture + ' ')
  assert.equal(exec('stage', '--file', join(output, filename)), 0)
  rmSync(join(output, filename))
  writeFileSync(join(app, 'random.html'), fixture)
  const isolated = await import(pathToFileURL(join(dir, 'tools.mjs')))
  isolated.copyRuntime(output)
  assert.deepEqual(readdirSync(output).sort(), ['game.html', 'main.cjs', 'package.json', 'policy.cjs'])
  assert.equal(readFileSync(join(output, 'game.html'), 'utf8'), fixture + ' ')
})
