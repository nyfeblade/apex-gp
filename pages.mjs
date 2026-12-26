// Stage only the tested standalone Original Teams game and its notices.
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  existsSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { names } from './originals.js'

const game = 'Apex GP - Original Teams.html'
const data = readFileSync(game)
if (
  !data.includes('<span>Original teams</span>') ||
  names.length !== 6 ||
  !names.every((name) => data.includes(name)) ||
  data.includes('<span>2025 liveries</span>') ||
  readdirSync('media').some((file) => file.startsWith('mark-')) ||
  ['sponsors.js', 'BRANDS.txt', 'teams.js'].some((file) => existsSync(file))
) {
  throw new Error('This site only accepts the six fictional teams.')
}
mkdirSync('_site', { recursive: true })
copyFileSync(game, '_site/index.html')
for (const file of ['CREDITS.txt', 'media/performances.json']) {
  copyFileSync(file, '_site/' + file.split('/').at(-1))
}
console.log(
  'Original Teams SHA-256',
  createHash('sha256').update(data).digest('hex'),
)
