import assert from 'node:assert/strict'
import { teamRadio } from './team-radio.js'

const caption = {
  replaceChildren(speaker, line) {
    this.line = line.textContent
  },
}
globalThis.document = {
  querySelector: (selector) =>
    selector === '#radio' ? caption : { classList: { toggle() {} } },
  createElement: () => ({}),
}
let spoken = 0,
  recorded = 0,
  reads = 0,
  cancelled = 0
globalThis.speechSynthesis = {
  getVoices: () => [{ lang: 'en-GB', localService: true }],
  speak() {
    spoken++
  },
  cancel() {
    cancelled++
  },
}
globalThis.SpeechSynthesisUtterance = class {}
globalThis.DATA = { story: { radio: 'AA==' } }
const param = { setValueAtTime() {}, linearRampToValueAtTime() {} }
const ctx = {
  currentTime: 0,
  state: 'running',
  async decodeAudioData() {
    reads++
    return {}
  },
  createGain: () => ({ gain: param, connect() {} }),
  createBufferSource: () => ({
    start() {
      recorded++
    },
    stop() {},
    connect: (to) => to,
    disconnect() {},
  }),
}
const options = { engineer: 2, sound: 1, effects: 85 }
const radio = teamRadio({ ctx, radio() {} }, options)
const race = { countdown: 4, elapsed: 0, player: {} }
const story = { ...race, chapter: { index: 0 }, qualifying: true, cars: [] }
const flush = () => new Promise((resolve) => setImmediate(resolve))
function flag(r) {
  radio.update({ ...r, countdown: 0, elapsed: 1, player: { flag: 1 } })
  assert.match(caption.line, /Yellow flag/)
}
for (const engineer of [2, 1, 0]) {
  options.engineer = engineer
  radio.reset(race)
  radio.update(race)
  assert.equal(caption.hidden, engineer === 0)
  if (engineer) flag(race)
  await flush()
  assert.deepEqual([reads, recorded, spoken], [0, 0, 0])
}
options.engineer = 2
radio.reset(story)
radio.update(story)
radio.reset(race)
await flush()
assert.deepEqual([reads, recorded, spoken], [1, 0, 0])
radio.reset(story)
radio.update(story)
await flush()
assert.equal(recorded, 1)
flag(story)
assert.equal(spoken, 1)
radio.reset(race)
assert.equal(cancelled, 1)
radio.update(race)
await flush()
assert.deepEqual([reads, recorded, spoken], [1, 1, 1])
radio.stop()
console.log(
  'Story-only voice, caption preferences and pending radio cancellation verified',
)
