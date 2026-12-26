import assert from 'node:assert/strict'
globalThis.APEX_LAYOUT = 1
const { race } = await import('./race.js')
const { raceMoments } = await import('./moments.js')
const standard = {
  laps: 3,
  assist: 0,
  brakeHelp: 0,
  damage: 1,
  auto: 0,
  energy: 1,
  compound: 1,
  seed: 21,
  difficulty: 1,
}
function brakeRun(weather) {
  const r = race({ ...standard, solo: 2, weather })
  const c = r.player
  Object.assign(c, { s: 20, v: 72, gear: 7, x: 0, temperature: 90 })
  for (let i = 0; i < 600 && c.v > 18; i++) r.tick({ brake: 1 })
  assert(c.v < 18.1 && c.strikes === 0)
  return c.s - 20
}
const [dry, dusk, rain] = [0, 1, 2].map(brakeRun)
assert.equal(dry, dusk)
assert(rain > dry * 1.1)
console.log(
  'Braking from 259 to 65 km/h, dry and wet distances in metres',
  dry.toFixed(1),
  rain.toFixed(1),
)
const highlights = raceMoments()
const r = race({
  ...standard,
  weather: 2,
  auto: 1,
  assist: 2,
  brakeHelp: 1,
  strategy: 1,
})
const history = []
let called = false
for (let i = 0; i < 90 * 60 && !r.finished; i++) {
  if (!called && r.player.laps === 1) {
    r.player.requested = 1
    called = true
  }
  r.update(0.1, {})
  if (!r.elapsed) continue
  const frame = { t: r.elapsed }
  history.push(frame)
  if (history.length > 200) history.shift()
  highlights.capture(r, history, frame)
}
assert(r.finished && r.player.finish)
const list = highlights.playlist()
assert.equal(list[0].title, 'Lights out')
assert(list.some((clip) => clip.title === 'Pit stop'))
assert(list.at(-1).title.includes('Checkered flag'))
assert(list.every((clip) => clip.frames.length > 1 && clip.frames.length < 120))
assert.equal(list[0].lap, 1)
assert.equal(list.at(-1).lap, 3)
assert(r.cars.every((c) => Number.isFinite(c.grip) && c.grip > 0))
assert(r.finishTable().length === 12)
highlights.clear()
assert(!highlights.playlist().length)
console.log(
  'Rain race, archived pit service, first and last lap highlights and cleanup verified',
)
