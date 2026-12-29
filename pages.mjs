// Produce the static web build exclusively from the verified public standalone.
import {
  writeFileSync,
  unlinkSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
} from 'node:fs'
import { preview } from './web-menu.js'
import { icon } from './icons.js'
import { circuitNames, distances } from './course-data.js'
import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { names } from './livery.js'

const game = 'Apex GP - Original Teams.html'
const files = new Map([
  [game, 'offline.html'],
  ['CREDITS.txt', 'CREDITS.txt'],
  ['media/performances.json', 'performances.json'],
])
const roster = ['Veloce', 'Orion', 'Vertex', 'Corsa', 'Riviera', 'Aurelia']
const data = readFileSync(game)
const png = 'data:image/png;base64,'
const first = data.indexOf(png)
if (
  !data.includes('<span>Original teams</span>') ||
  JSON.stringify(names) !== JSON.stringify(roster) ||
  !roster.every((name) => data.includes(name)) ||
  data.includes('<span>2025 liveries</span>') ||
  // The grandstand is the only PNG in the public game.
  first < 0 ||
  data.indexOf(png, first + png.length) !== -1 ||
  !data.includes(
    png + readFileSync('media/grandstand.png').toString('base64'),
  ) ||
  readdirSync('media').some((name) => /^mark-/i.test(name)) ||
  ['sponsors.js', 'BRANDS.txt', 'teams.js'].some((file) => existsSync(file))
) {
  throw new Error('This site only accepts the six fictional teams.')
}
mkdirSync('_site', { recursive: true })
const assetPattern = /^asset-[0-9a-f]{24}\.(?:bin|mp3|webp|js|woff2)$/
const allowed = new Set(['index.html', ...files.values()])
if (!lstatSync('_site').isDirectory()) throw new Error('Missing _site folder')
const old = readdirSync('_site', { withFileTypes: true })
if (
  old.some(
    (entry) =>
      !entry.isFile() ||
      !(allowed.has(entry.name) || assetPattern.test(entry.name)),
  )
) {
  throw new Error('Unexpected content in _site. Move it out before publishing.')
}
const site = new Map()
for (const [source, dest] of files) {
  if (!lstatSync(source).isFile()) throw new Error('Invalid input ' + source)
  site.set(dest, source === game ? data : readFileSync(source))
}
const html = data.toString()
const start = html.indexOf('const DATA=') + 'const DATA='.length
const marker = ';/*end-data*/'
const end = html.indexOf(marker, start)
const stop = html.indexOf('</script>', end)
if (start < 12 || end < start || stop < end)
  throw new Error('Standalone data missing')
const source = JSON.parse(html.slice(start, end))
const hash = (b) => createHash('sha256').update(b).digest('hex')
function asset(bytes, extension, key = bytes) {
  const file = 'asset-' + hash(key).slice(0, 24) + '.' + extension
  if (site.has(file) && !site.get(file).equals(bytes))
    throw new Error('Duplicate asset name')
  site.set(file, bytes)
  return './' + file
}
const app = asset(Buffer.from(html.slice(end + marker.length, stop)), 'js')
const spec = {},
  compact = {}
sharp.simd(false)
sharp.concurrency(1)
// Name image variants by the exact reviewed input and encoder recipe.
// This keeps URLs stable across architectures with different pixel rounding.
async function texture(key, bytes, small) {
  const width =
    key === 'leaves'
      ? 1536
      : key === 'sky' || key === 'alps'
        ? small
          ? 2048
          : 4096
        : key === 'track'
          ? small
            ? 1024
            : 2048
          : small
            ? 640
            : 1536
  const quality =
    key === 'leaves' ? 64 : key === 'grandstand' ? 75 : small ? 71 : 81
  const settings = { quality, effort: 3 }
  const image = await sharp(bytes)
    .resize({ width, withoutEnlargement: true })
    .webp(settings)
    .toBuffer()
  return asset(
    image,
    'webp',
    JSON.stringify([sharp.versions.sharp, hash(bytes), width, settings]),
  )
}
function binary(s, ext) {
  const bytes = Buffer.from(s.slice(s.indexOf(',') + 1), 'base64')
  if (!bytes.length) throw new Error('Empty ' + ext + ' resource')
  return asset(bytes, ext)
}
for (const [key, value] of Object.entries(source)) {
  if (typeof value === 'object') {
    spec[key] = {}
    for (const [name, s] of Object.entries(value)) {
      spec[key][name] = binary(
        s,
        key === 'wheel'
          ? 'bin'
          : s.startsWith('data:image/webp;')
            ? 'webp'
            : 'mp3',
      )
    }
  } else if (value.startsWith('data:image/')) {
    const bytes = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64')
    spec[key] = await texture(key, bytes, false)
    compact[key] = await texture(key, bytes, true)
  } else
    spec[key] = binary(value, ['car', 'faceRig'].includes(key) ? 'bin' : 'mp3')
}
const boot =
  html.slice(0, start) +
  JSON.stringify(spec) +
  `;
if(matchMedia('(pointer: coarse)').matches || navigator.connection?.saveData || (navigator.deviceMemory||8)<=4)
  Object.assign(DATA,${JSON.stringify(compact)});
// Start the circuit textures while the engine is in flight. The loader
// later requests the same URLs and reuses these responses.
for(const file of Object.values(DATA)){
  if(typeof file!=='string'||!file.endsWith('.webp'))continue;
  const link=document.createElement('link');
  link.rel='preload';link.as='image';link.href=file;link.fetchPriority='low';
  document.head.appendChild(link)
}
</script><script src="${app}" fetchpriority="high" onerror="document.querySelector('#loading small').textContent='Could not load game. Check your connection and reload.'">` +
  html.slice(stop)
const shell = boot
  .replace(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/g, (_, encoded) =>
    binary(encoded, 'woff2'),
  )
  .replace(/<i data-icon="([a-z]+)"><\/i>/g, (html, name) =>
    html.replace('</i>', icon(name) + '</i>'),
  )
  .replace(
    '</script><script src=',
    () =>
      ';(' +
      preview.toString() +
      ')(' +
      JSON.stringify(circuitNames) +
      ',' +
      JSON.stringify(distances) +
      ')</script><script defer src=',
  )
  .replace(
    '</head>',
    '<link rel="preload" as="image" fetchpriority="high" href="' +
      spec.story.duel +
      '"><link rel="preload" href="' +
      spec.car +
      '" as="fetch" crossorigin fetchpriority="low"></head>',
  )
site.set('index.html', Buffer.from(shell))
if (
  shell.length > 350000 ||
  shell.includes('data:image/png;base64,') ||
  shell.includes('data:audio/mpeg;base64,')
)
  throw new Error('Large inline resource in web shell')
for (const [id, table] of [
  ['Desktop', spec],
  ['Compact', { ...spec, ...compact }],
]) {
  let fonts = 0
  for (const [f, b] of site) if (f.endsWith('.woff2')) fonts += b.length
  let initial =
    fonts +
    site.get('index.html').length +
    site.get(app.slice(2)).length +
    site.get(spec.story.duel.slice(2)).length
  for (const s of Object.values(table)) {
    if (typeof s === 'string' && (s.endsWith('webp') || s === spec.car))
      initial += site.get(s.slice(2)).length
  }
  console.log(id, 'startup before HTTP compression', initial, 'bytes')
  if (initial > (id === 'Compact' ? 5500000 : 11000000))
    throw new Error('Startup size budget exceeded')
}
for (const [file, bytes] of site) writeFileSync('_site/' + file, bytes)
for (const entry of old)
  if (!site.has(entry.name)) unlinkSync('_site/' + entry.name)
console.log('Original Teams SHA-256', hash(data))
