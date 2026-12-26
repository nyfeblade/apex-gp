// Only stage the standalone game and its two public notices.
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { names } from './livery.js'

const game = 'Apex GP - Original Teams.html'
const files = new Map([
  [game, 'index.html'],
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
  !data.includes(png + readFileSync('media/grandstand.png').toString('base64')) ||
  readdirSync('media').some((name) => /^mark-/i.test(name)) ||
  ['sponsors.js', 'BRANDS.txt', 'teams.js'].some((file) => existsSync(file))
) {
  throw new Error('This site only accepts the six fictional teams.')
}
mkdirSync('_site', { recursive: true })
const allowed = new Set(files.values())
if (
  !lstatSync('_site').isDirectory() ||
  readdirSync('_site', { withFileTypes: true }).some(
    (entry) => !entry.isFile() || !allowed.has(entry.name),
  )
) {
  throw new Error('Unexpected content in _site. Move it out before publishing.')
}
for (const [source, destination] of files) {
  if (!lstatSync(source).isFile()) throw new Error('Invalid input ' + source)
  copyFileSync(source, '_site/' + destination)
}
console.log('Original Teams SHA-256', createHash('sha256').update(data).digest('hex'))
