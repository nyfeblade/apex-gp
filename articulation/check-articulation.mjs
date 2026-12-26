// node check-articulation.mjs "/path/to/Apex GP" phones.json
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const project = process.argv[2]
const { viseme } = await import(
  pathToFileURL(path.resolve(project, 'story-articulation.js'))
)
const source = fs.readFileSync(path.resolve(project, 'story-voices.js'), 'utf8')
const report = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
const rest = { open: 0, seal: 0, round: 0, wide: 0, teeth: 0, lower: 0 }
let lines = 0,
  words = 0,
  phones = 0,
  seals = 0,
  bites = 0,
  frames = 0
for (const [key, rows] of Object.entries(report)) {
  const pattern = new RegExp(
    '\\b' +
      key +
      ':\\s*\\[\\s*[\'"]\\w+[\'"],\\s*[\'"][^\'"]+[\'"],\\s*([0-9.]+),\\s*([0-9.]+)',
  )
  const [, start, duration] = source.match(pattern)
  const line = { start: +start, duration: +duration }
  assert.deepEqual(viseme(line, -0.1), rest)
  assert.deepEqual(viseme(line, line.duration), rest)
  let max = 0
  for (let t = 0; t < line.duration; t += 1 / 120) {
    const shape = viseme(line, t)
    for (const val of Object.values(shape))
      assert(val >= 0 && val <= 1, key + ' ' + t + ' ' + val)
    max = Math.max(max, shape.open)
    frames++
  }
  assert(max > 0.4, key)
  for (const [word, segments] of rows) {
    if (!word.startsWith('<')) words++
    for (const [symbol, offset, d] of segments) {
      if (symbol === 'SIL') continue
      phones++
      const at = (offset + d / 2) * 0.01 - 0.028
      const v = viseme(line, at)
      if (['P', 'B', 'M'].includes(symbol)) {
        assert(
          v.seal > 0.97 && v.open < 0.01 && v.lower < 0.01,
          key + ' ' + word + ' ' + JSON.stringify(v),
        )
        seals++
      }
      if (['F', 'V'].includes(symbol)) {
        assert(v.teeth > 0.9, key + ' ' + word + ' ' + JSON.stringify(v))
        bites++
      }
    }
  }
  lines++
}
assert.equal(lines, 77)
console.log({ lines, words, phones, seals, bites, frames })
