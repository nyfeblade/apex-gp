import { basename, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import policy from './app/policy.cjs'

export const filename = 'Apex GP - Original Teams.html'
const root = import.meta.dirname
const folder = join(root, 'app')
const staged = join(folder, 'game.html')
const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
const dependencies = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).devDependencies

function check(file) {
  if (!existsSync(file) || !lstatSync(file).isFile()) {
    throw new Error('Missing regular file: ' + file + '. Run npm run stage with the path to the Original Teams standalone.')
  }
  const data = readFileSync(file)
  policy.headersFor(data.toString('utf8'))
  return data
}

function stage(args) {
  if (args.length && (args.length !== 2 || args[0] !== '--file')) {
    throw new Error('Usage: npm run stage -- --file "path/to/' + filename + '"')
  }
  const choices = [resolve(root, '..', filename), resolve(root, '..', 'Apex GP', filename)]
  const src = args.length ? resolve(args[1]) : choices.find(file => existsSync(file))
  if (!src || basename(src) !== filename) throw new Error('Select a file named exactly "' + filename + '" with --file.')
  const data = check(src)
  if (!lstatSync(folder).isDirectory()) throw new Error('Expected the app source folder.')
  const temp = mkdtempSync(join(root, '.stage-'))
  try {
    const target = join(temp, 'game.html')
    writeFileSync(target, data, { flag: 'wx' })
    renameSync(target, staged)
    console.log('Staged ' + src + ' in app/game.html')
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

export function options(dir, out, platform, arch) {
  if (!['darwin', 'win32'].includes(platform) || !['x64', 'arm64'].includes(arch)) {
    throw new Error('Package on macOS or Windows with x64 or arm64 Node.js.')
  }
  return {
    dir, out, platform, arch, name: manifest.productName,
    ...(platform === 'darwin' ? { icon: join(root,'Apex.icns') } : {}),
    appVersion: manifest.version, appBundleId: 'game.apexgp.originalteams',
    electronVersion: dependencies.electron, asar: true, prune: false,
    overwrite: false,
    extendInfo: { NSCameraUsageDescription: 'Optional camera steering tracks your hands or a held object on this device.' },
  }
}

export function copyRuntime(destination) {
  check(staged)
  for (const name of ['package.json', 'main.cjs', 'policy.cjs', 'game.html']) {
    const file = join(folder, name)
    if (!lstatSync(file).isFile()) throw new Error('Expected a regular file: ' + file)
    copyFileSync(file, join(destination, name))
  }
}

async function portable() {
  const dist = join(root, 'dist')
  const opts = options('', dist, process.platform, process.arch)
  check(staged)
  const { packager } = await import('@electron/packager')
  mkdirSync(dist, { recursive: true })
  if (!lstatSync(dist).isDirectory()) throw new Error('Expected a local dist directory.')
  const tmp = mkdtempSync(join(tmpdir(), 'apex-original-'))
  try {
    copyRuntime(tmp)
    const out = mkdtempSync(join(dist, 'playtest-'))
    const paths = await packager({ ...opts, dir: tmp, out })
    if (paths.length !== 1) throw new Error('No single desktop package was created.')
    console.log('Playtest folder: ' + paths[0])
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, ...args] = process.argv.slice(2)
    if (command === 'stage') stage(args)
    else if (command === 'portable' && !args.length) await portable()
    else if (command === 'check' && !args.length) check(staged)
    else throw new Error('Use stage, check or portable.')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
