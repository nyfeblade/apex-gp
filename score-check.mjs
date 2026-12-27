// Run with node score-check.mjs. Clocks and buffers are deterministic. No
// audio device, network, wall-clock timing, or recorded music is required.
import assert from 'node:assert/strict'
import { length } from './math.js'
import { cues, racePressure, raceScore } from './race-score.js'
import { director } from './director.js'

function near(actual, expected, epsilon = 1e-6) {
  assert(
    Math.abs(actual - expected) < epsilon,
    `expected ${expected}, got ${actual}`,
  )
}
const flush = () => new Promise((resolve) => setImmediate(resolve))
const encode = (s) => Buffer.from(s).toString('base64')
const ids = ['air', 'garage', 'result', 'impact', 'win']
globalThis.DATA = {
  score: Object.fromEntries([...ids, 'ticking'].map((id) => [id, encode(id)])),
  pulse: Object.fromEntries(ids.map((id) => [id, encode(id + '-pulse')])),
}

// Record the actual source → gain → output routing and all automation times.
// Only deck crossfades use linear interpolation. For the mix and stems test
// the requested target and time constant rather than a fake DSP response.
class Gain {
  events = []
  gain = {
    value: 1,
    setTargetAtTime: (value, time, tau) => {
      assert(Number.isFinite(value) && Number.isFinite(time) && tau > 0)
      this.target = value
      this.tau = tau
    },
    setValueAtTime: (v, t) => this.events.push({ v, t }),
    linearRampToValueAtTime: (v, t) => this.events.push({ v, t, linear: true }),
  }
  connect(out) {
    return (this.out = out)
  }
  level(time) {
    let prev
    for (const event of this.events) {
      if (event.t > time) {
        if (!prev) return 0
        if (!event.linear) return prev.v
        return (
          prev.v + ((event.v - prev.v) * (time - prev.t)) / (event.t - prev.t)
        )
      }
      prev = event
    }
    return prev?.v ?? 0
  }
}
class Context {
  currentTime = 0
  sources = []
  decoded = []
  async decodeAudioData(bytes) {
    const id = Buffer.from(bytes).toString()
    this.decoded.push(id)
    if (this.fail?.(id)) throw Error('Synthetic decode failure')
    return { id }
  }
  createGain() {
    return new Gain()
  }
  createBiquadFilter() {
    return Object.assign(new Gain(), { frequency: { value: 350 } })
  }
  createBufferSource() {
    const node = {
      connect(out) {
        return (this.out = out)
      },
      start(at, offset) {
        assert.equal(this.at, undefined)
        assert(at >= 0 && offset >= 0)
        this.at = at
        this.offset = offset
        this.origin = at - offset
      },
      stop(t) {
        assert(Number.isFinite(t))
        this.until = t
      },
    }
    this.sources.push(node)
    return node
  }
  last(id) {
    return this.sources.findLast((s) => s.buffer.id === id)
  }
  live() {
    return this.sources.filter(
      (s) => s.at <= this.currentTime && s.until > this.currentTime,
    )
  }
}

function session() {
  const player = { rank: 4, v: 56, laps: 1, s: length + 100 }
  const opponent = { rank: 3, v: 54, s: player.s + 8 }
  return {
    player,
    cars: [player, opponent],
    elapsed: 40,
    laps: 5,
    incidents: [],
  }
}
const settings = () => ({ sound: 1, music: 70, battleMusic: 2, scenes: 1 })
function setup() {
  const r = session(),
    [p, c] = r.cars,
    opts = settings(),
    ctx = new Context()
  const audio = {
    ctx,
    mixOut: {},
    musicSpace(n) {
      this.space = n
    },
  }
  const score = raceScore(opts, audio)
  function frames(n = 1, dt = 0.05) {
    for (let i = 0; i < n; i++) {
      ctx.currentTime += dt
      score.drive(r, dt)
    }
  }
  async function start() {
    score.prepare(r)
    await flush()
    frames()
  }
  return { r, p, c, opts, ctx, audio, score, frames, start }
}

const nodeMap = new Map(),
  voices = []
const bodyClasses = new Set()
globalThis.document = {
  body: { classList: { contains: (name) => bodyClasses.has(name) } },
  hidden: false,
  addEventListener() {},
  querySelector(id) {
    if (id === '.filmPaused') return nodeMap.get(id) ?? null
    if (!nodeMap.has(id))
      nodeMap.set(id, { hidden: true, style: {}, dataset: {} })
    return nodeMap.get(id)
  },
}
globalThis.addEventListener = () => {}
globalThis.Audio = class {
  paused = true
  currentTime = 0
  constructor() {
    voices.push(this)
  }
  async play() {
    this.paused = false
  }
  pause() {
    this.paused = true
  }
}

function pressure() {
  const r = session(),
    [p, c] = r.cars
  const read = racePressure()
  function step(n) {
    let state
    while (n--) state = read(r, 0.05)
    return state
  }
  // The same gap is more urgent when the following car is gaining.
  function closingHeat(ahead, closing) {
    const sample = session(),
      reader = racePressure()
    const [driver, rival] = sample.cars
    rival.s = driver.s + (ahead ? 20 : -20)
    rival.rank = driver.rank + (ahead ? -1 : 1)
    const fast = closing === ahead
    driver.v = fast ? 58 : 50
    rival.v = fast ? 50 : 58
    for (let i = 0; i < 50; i++) reader(sample, 0.05)
    return reader(sample, 0.05).heat
  }
  for (const ahead of [false, true]) {
    assert(closingHeat(ahead, true) > closingHeat(ahead, false) + 0.2)
  }
  // A single pass or a brief overlap should not trigger a cue.
  assert(!step(8).engaged)
  c.s += 200
  assert(!step(20).engaged)
  // The next car has crossed the timing line. Both distances are unwrapped.
  p.s = 2 * length - 4
  c.s = 2 * length + 3
  assert(step(32).heat > 0.65)
  c.s += length
  assert(step(60).engaged)
  assert(!step(12).engaged)
  assert(step(200).heat < 0.03)
  // Track proximity alone cannot detect a pass on a different lap.
  c.s = p.s - length + 1
  assert(!step(40).engaged)
  c.s = p.s - 6
  c.rank = 5
  assert(step(23).engaged)
  for (const [object, properties] of [
    [r, { solo: true, finished: true, elapsed: 2 }],
    [p, { pit: 1, retired: true, flag: 1, v: 7 }],
    [
      c,
      {
        rank: 6,
        pit: 1,
        finish: 42,
        retired: true,
        cleared: true,
        spin: 1,
        v: 2,
      },
    ],
  ]) {
    for (const [key, value] of Object.entries(properties)) {
      const saved = object[key]
      object[key] = value
      assert(!step(100).engaged, `false battle with ${key}=${value}`)
      object[key] = saved
    }
  }
  // A clean final lap still builds energy, including with no nearby rival.
  c.s += 200
  p.laps = 4
  p.s = 4 * length
  const early = step(100)
  assert(early.engaged && early.final && early.heat > 0.5)
  p.s += 0.96 * length
  assert(step(100).heat > early.heat + 0.25)
  r.laps = Infinity
  assert(!step(1).engaged)
}

async function battles() {
  const { p, c, r, opts, ctx, score, frames, start } = setup()
  opts.battleMusic = 1
  await start()
  frames(6)
  assert(!score.active())
  frames(9)
  assert(score.active())
  const song = ctx.last('air'),
    pulse = ctx.last('air-pulse')
  assert(song.offset < cues.air.start)
  near(pulse.at, song.origin + cues.air.start - 0.02)
  near(pulse.loopEnd, cues.air.beat * 32)
  assert(pulse.loop && pulse.out.out === song.out)
  const output = song.out.out
  assert.equal(pulse.out.target, 0)
  frames(75)
  assert(pulse.out.target > 0.25)
  const full = output.target
  c.s += 200
  frames(60)
  assert(score.active())
  frames(40)
  assert(output.target < full * 0.65 && output.target > 0)
  frames(40)
  assert(!score.active())
  frames(14)
  assert.equal(ctx.live().length, 0)
  p.laps = r.laps - 1
  p.s = (p.laps + 0.65) * length
  frames(40)
  assert(score.active())
  assert(ctx.last('air').offset > song.offset)
  assert(ctx.last('air-pulse').out.target > 0)
  assert(!ctx.decoded.includes('ticking'))
}

async function opening() {
  const { p, c, r, ctx, opts, score, frames, start } = setup()
  c.s += 200
  await start()
  frames(30)
  const song = ctx.last('ticking'),
    bass = song.out,
    attack = bass.out,
    master = attack.out,
    output = master.out
  near(song.offset, 0)
  assert.equal(bass.type, 'lowshelf')
  assert.equal(attack.type, 'highshelf')
  near(bass.target, 0)
  near(attack.target, 0)
  near(master.level(ctx.currentTime), cues.ticking.trim)
  assert.deepEqual(ctx.decoded, ['ticking'])
  const base = output.target
  c.s -= 200
  frames(90)
  assert(bass.target > 1 && attack.target > 0.7 && output.target > base)
  p.flag = 1
  frames(80)
  assert(bass.target < 0.01 && attack.target < 0.01)
  p.flag = 0
  p.laps = r.laps - 1
  p.s = (p.laps + 0.95) * length
  frames(80)
  assert(bass.target > 1 && attack.target > 0.7 && output.target > base)
  assert.equal(ctx.sources.length, 1)
  const mark = ctx.currentTime - song.origin
  score.pause()
  ctx.currentTime += 30
  frames()
  near(ctx.last('ticking').offset, mark)
  opts.battleMusic = 1
  frames()
  await flush()
  frames(10)
  assert.deepEqual(
    ctx.live().map((s) => s.buffer.id),
    ['air'],
  )
  opts.battleMusic = 2
  frames(20)
  near(ctx.last('ticking').offset, 0)
  assert.deepEqual(
    ctx.live().map((s) => s.buffer.id),
    ['ticking'],
  )
}

// Advance through the new pickup before exercising all original stem tests.
async function firstStem(ctx, frames) {
  const song = ctx.last('ticking')
  ctx.currentTime = song.origin + cues.ticking.change - 2
  frames()
  await flush()
  frames()
  ctx.currentTime = song.origin + cues.ticking.end + 2
  frames()
}

async function continuous() {
  const { p, r, ctx, audio, opts, score, frames, start } = setup()
  r.solo = true
  await start()
  await firstStem(ctx, frames)
  frames(30)
  const song = ctx.last('air'),
    output = song.out.out
  assert.equal(output.out, audio.mixOut)
  assert.equal(audio.space, 1)
  assert.equal(ctx.last('air-pulse').out.target, 0)
  const normal = output.target
  assert(normal > 0.5 && normal < 0.7)
  for (const [obj, key, value, ratio] of [
    [p, 'shift', 0.05, 0.94],
    [p, 'lock', 0.24, 0.83],
    [p, 'slipLoad', 1, 0.83],
    [p, 'pit', 1, 0.53],
    [p, 'flag', 1, 0.69],
    [r, 'countdown', 2, 0.79],
    [p, 'scrape', 0.1, 0.48],
    [p, 'knock', -0.15, 0.48],
  ]) {
    obj[key] = value
    frames()
    near(output.target, normal * ratio)
    obj[key] = 0
    if (ratio === 0.48) {
      frames(5)
      near(output.target, normal * ratio)
      assert(output.tau < 0.08)
    }
    frames(15)
    near(output.target, normal)
  }
  opts.music /= 2
  frames()
  near(output.target, normal / 2)
  near(audio.space, 0.5)
  // Freeze the bookmark during service and an explicit pause. The looped
  // percussion stem must resume in phase with the same musical bar.
  for (const pit of [true, false]) {
    const prev = ctx.last('air')
    if (pit) {
      p.pit = 2
      frames()
    } else score.pause()
    const bookmark = ctx.currentTime - prev.origin
    assert(!score.active())
    assert.equal(audio.space, 0)
    assert.equal(prev.out.out.target, 0)
    ctx.currentTime += 20
    assert.equal(ctx.live().length, 0)
    p.pit = pit ? 3 : 0
    frames()
    const song = ctx.last('air'),
      pulse = ctx.last('air-pulse')
    near(song.offset, bookmark)
    near(pulse.offset, (bookmark - cues.air.start + 0.02) % pulse.loopEnd)
    frames(5)
    assert.equal(ctx.live().length, 2)
  }
  assert.deepEqual(ctx.decoded, ['ticking', 'air', 'air-pulse'])
}

async function transitions(mode) {
  const { ctx, opts, start, frames } = setup()
  opts.battleMusic = mode
  await start()
  frames(15)
  const order =
    mode === 1
      ? ['air', 'garage', 'result']
      : ['ticking', 'air', 'garage', 'result']
  for (const id of order) {
    const d =
      id === 'result' && mode === 2
        ? { ...cues.result, next: 'ticking', pickup: 0, rise: 2.64 }
        : cues[id]
    const song = ctx.last(id)
    const change = song.origin + d.change,
      end = song.origin + d.end
    ctx.currentTime = change - 10
    frames()
    await flush()
    assert(ctx.decoded.includes(d.next))
    ctx.currentTime = change - 3
    frames()
    const incoming = ctx.last(d.next)
    near(incoming.at, change)
    near(incoming.offset, d.pickup)
    near(song.until, end + 0.015)
    const master = (source) =>
      source.buffer.id === 'ticking' ? source.out.out.out : source.out
    near(master(incoming).level(change), 0)
    near(master(incoming).level(change + d.rise), cues[d.next].trim)
    near(master(song).level(change), d.trim)
    near(master(song).level(end), 0)
    // Advance the sample clock across the whole overlap without a render.
    for (let t = change; t < end; t += 0.1) {
      const out = master(song).level(t),
        into = master(incoming).level(t)
      assert(out >= 0 && into >= 0 && Math.hypot(out, into) > 0.57)
    }
    ctx.currentTime = end + 0.1
    frames()
    // The final return to Air has a drumless pickup beyond the crossfade.
    assert.deepEqual(
      ctx.live().filter((s) => !s.loop),
      [incoming],
    )
    ctx.currentTime = Math.max(
      ctx.currentTime,
      incoming.origin + cues[d.next].start,
    )
    frames(5)
    assert.equal(ctx.live().length, d.next === 'ticking' ? 1 : 2)
    assert.equal(
      ctx.live().find((s) => !s.loop),
      incoming,
    )
  }
  if (mode === 1) assert(!ctx.decoded.includes('ticking'))
}

async function lateDecode() {
  const { ctx, start, frames, score } = setup()
  await start()
  await firstStem(ctx, frames)
  const song = ctx.last('air'),
    change = song.origin + cues.air.change
  ctx.currentTime = change + 1.15
  frames()
  await flush()
  frames()
  const incoming = ctx.last('garage')
  assert(incoming.at >= ctx.currentTime)
  near(incoming.offset - cues.air.pickup, incoming.at - change)
  ctx.currentTime += 1
  score.pause()
  const position = ctx.currentTime - incoming.origin
  ctx.currentTime += 20
  frames()
  near(ctx.last('garage').offset, position)
  assert.equal(ctx.last('air'), song)
}

async function silence() {
  for (const guard of [
    'events',
    'sound',
    'music',
    'hidden',
    'finished',
    'retired',
  ]) {
    const { r, p, opts, ctx, score, audio, start, frames } = setup()
    await start()
    frames(15)
    if (guard === 'events') opts.battleMusic = 0
    if (guard === 'sound') opts.sound = 0
    if (guard === 'music') opts.music = 0
    if (guard === 'hidden') document.hidden = true
    if (guard === 'finished') r.finished = true
    if (guard === 'retired') p.retired = true
    frames(40)
    assert(!score.active(), guard)
    assert.equal(audio.space, 0)
    assert.equal(ctx.live().length, 0)
    assert.equal(ctx.sources.length, 1)
    document.hidden = false
  }
  const { r, opts, ctx, score, frames, start } = setup()
  opts.battleMusic = 0
  await start()
  assert.equal(ctx.decoded.length, 0)
  opts.battleMusic = 2
  r.qualifying = true
  ctx.fail = (id) => id.endsWith('-pulse')
  await start()
  frames(20)
  assert(score.active())
  assert.deepEqual(
    ctx.live().map((s) => s.buffer.id),
    ['ticking'],
  )
  await firstStem(ctx, frames)
  assert.deepEqual(
    ctx.live().map((s) => s.buffer.id),
    ['air'],
  )
  opts.sound = 0
  frames(10)
  opts.sound = 1
  frames(5)
  assert.equal(ctx.live().length, 1)
  const noContext = raceScore(opts, {})
  noContext.prepare(r)
  noContext.drive(r, 0.05)
  assert(!noContext.active())
}

async function sceneOptions() {
  for (const mode of [0, 1, 2]) {
    const { r, opts, audio, ctx } = setup()
    r.solo = true
    opts.battleMusic = mode
    opts.scenes = 0
    const cut = director(opts, audio)
    const before = voices.length
    assert(!cut.play('intro', r))
    assert.equal(voices.length, before)
    await flush()
    cut.drive(r, 0.05)
    ctx.currentTime += 0.3
    assert.equal(ctx.live().length, mode === 2 ? 1 : 0)
    if (mode === 2) {
      const opening = ctx.last('ticking')
      near(opening.offset, 0)
      ctx.currentTime += 10
      cut.stop()
      ctx.currentTime += 2
      const restart = session()
      cut.drive(restart, 0.05)
      // Restarting a race should get a new cue, not the old bookmark.
      near(ctx.last('ticking').offset, opening.offset)
    }
  }
}

async function movie() {
  for (const mode of [0, 1])
    for (const qualifying of [false, true]) {
      const { r, opts, audio, ctx } = setup()
      r.qualifying = qualifying
      opts.battleMusic = mode
      const cut = director(opts, audio)
      assert(cut.play('intro', r))
      await flush()
      assert(
        voices.at(-1).src.endsWith(DATA.score[qualifying ? 'garage' : 'air']),
      )
      assert(!ctx.decoded.includes('ticking'))
      cut.stop()
    }
  for (const qualifying of [false, true]) {
    const { r, opts, audio, ctx } = setup()
    r.qualifying = qualifying
    const cut = director(opts, audio),
      id = 'ticking'
    assert(cut.play('intro', r))
    await flush()
    const song = voices.at(-1)
    assert(song.src.endsWith(DATA.score[id]) && !song.paused)
    const bar = document.querySelector('#movieBar')
    const progress = () => Number(bar.style.transform.slice(7, -1))
    let previous = 0
    // A coarse clock, a complete stall, a small seek backwards and recovery.
    // The camera clock must never stop or jump directly to the media time.
    for (let i = 1; i <= 200; i++) {
      if (i < 35 && i % 6 === 0) song.currentTime += 0.1
      if (i === 52) song.currentTime -= 0.12
      if (i === 85) song.currentTime += 1.1
      if (i > 85) song.currentTime += 1 / 60
      cut.tick(1 / 60)
      const now = progress()
      assert(now > previous && now - previous < 0.015)
      previous = now
    }
    assert(previous > 0.33 && previous < 0.45)
    for (let i = 0; !cut.over() && i < 400; i++) {
      song.currentTime += 1 / 60
      cut.tick(1 / 60)
    }
    assert(cut.over())
    near(progress(), 1)
    cut.stop()
    cut.drive(r, 1 / 60)
    near(ctx.last(id).offset, song.currentTime)
    for (let i = 0; i < 60; i++) cut.tick(1 / 60)
    assert(song.paused)
    ctx.currentTime += 4
    const mark = ctx.currentTime - ctx.last(id).origin
    cut.stop()
    cut.highlights(true)
    cut.tick(0.1)
    assert(!voices.at(-1).paused)
    ctx.currentTime += 5
    cut.highlights(false)
    cut.drive(r, 0.05)
    near(ctx.last(id).offset, mark)
  }
  {
    const { r, opts, audio, ctx } = setup()
    const cut = director(opts, audio)
    assert(cut.play('intro', r))
    await flush()
    for (let i = 0; i < 220 && !cut.over(); i++) cut.tick(0.05)
    assert(cut.over())
    cut.stop()
    cut.drive(r, 0.05)
    assert(Math.abs(ctx.last('ticking').offset - 11.3) < 0.055)
  }
  {
    const { r, opts, audio } = setup()
    const cut = director(opts, audio)
    assert(cut.play('intro', r))
    await flush()
    const song = voices.at(-1)
    function settle() {
      for (let i = 0; i < 40; i++) {
        song.currentTime += 0.05
        cut.tick(0.05)
      }
      return song.volume
    }
    const full = settle()
    assert(full > 0)
    bodyClasses.add('showingStoryFilm')
    near(settle(), full * 0.39, 1e-4)
    nodeMap.set('.filmPaused', {})
    near(settle(), 0, 1e-4)
    nodeMap.delete('.filmPaused')
    bodyClasses.clear()
    near(settle(), full, 1e-4)
    cut.stop()
  }
  const { r, opts, audio, ctx } = setup()
  opts.sound = 0
  const cut = director(opts, audio)
  assert(cut.play('intro', r))
  for (let i = 0; i < 220; i++) cut.tick(0.05)
  assert(cut.over() && voices.at(-1).paused)
  assert.equal(ctx.decoded.length, 0)
}

pressure()
await battles()
await opening()
await continuous()
await transitions(1)
await transitions(2)
await lateDecode()
await silence()
await sceneOptions()
await movie()
console.log(
  'Score checks passed for race pressure, battles, continuous play, stems, transitions, ducking, pause, silence and stalled film clocks.',
)
