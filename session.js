import { driverMotion } from './driver-motion.js'
import { wheelMotion } from './wheel-motion.js'
// A narrow, renderer-independent interface. A native or WebAssembly adapter
// can implement makeKernel without changing the race screen, sound or replay.
import { race, entryList } from './race.js'
import { noContacts, keepContact, replaceWing } from './damage.js'
import { cornerLog } from './corner-log.js'
import { gridCode } from './grid.js'
import { configure, readings } from './thermals.js'
// The optional instrument channel leaves the fixed v6 input and output
// buffers available to existing native and replay adapters.
export const conditions = ['weather', 'rain', 'wetness', 'dryLine', 'rubber']
export const instruments = [
  ...readings,
  'weather',
  'brakeBias',
  'engineMap',
  'fade',
  'frontHot',
  'rearHot',
  'frontFade',
  'rearFade',
  'water',
  'marbles',
  'pickup',
  'aeroBalance',
  'reliability',
]
export const version = 6
export const inputFields = [
  'throttle',
  'brake',
  'steer',
  'boost',
  'drift',
  'analog',
  'assist',
  'auto',
  'shift',
  'recover',
  'brakeHelp',
  'energy',
  'response',
  'box',
]
export const settings = [
  'laps',
  'difficulty',
  'solo',
  'paint',
  'compound',
  'bias',
  'manual',
  'damage',
  'seed',
  'intense',
  'strategy',
  'practice',
  'gridSlot',
  'gridCode',
  'weather',
]
export const header = [
  'countdown',
  'elapsed',
  'finished',
  'laps',
  'solo',
  'count',
  'recovered',
  // Keep these four v6 slots at zero for existing telemetry readers.
  'sc',
  'scS',
  'scV',
  'scX',
  'yellow',
  'yellowS',
  'green',
  'flagMask',
  'free',
  'qualifying',
]
export const fields =
  'id team num rank s x v a dx angle turn gear shift boost firing throttle pressure braking reverse laps finish best lapStart drift slip yawRate lateral frontAngle slipLoad spin rotation knock hop broken alignment front rear temperature wear lock compound slipRatio assistBrake overRev grip dirty manual rpm limiter floor gearbox cooling heat power hull linkFL linkFR linkRL linkRR lossFL lossFR lossRL lossRR scuffL scuffR punctures flat drag pull retired stopped disabled cleared impactKN energyKJ hitSide hitEnd strikes scrape bodyRate frontSlip rearSlip kerb kerbL kerbR clearance suggested managed peakSpeed roadGrip flag limit hazard attack opponent battles passes locks spins pit requested stops pitTime pitPos pitWing oldTyre nextTyre service pitWait penalty gridSlot fuel fuelStart stint'.split(
    ' ',
  )
const defaults = [3, 1, 0, 0, 1, 56, 0, 1, 1, 0, 0, 0, -1, 0, 0]
export const setupPacket = (options) =>
  Float64Array.from(settings, (name, i) =>
    name === 'gridCode' && options.grid
      ? gridCode(options.grid)
      : (options[name] ?? defaults[i]),
  )
export function makeKernel(setup, emit, chapter) {
  const options = Object.fromEntries(settings.map((s, i) => [s, setup[i]]))
  options.chapter = chapter
  const sim = race(options, emit)
  const output = new Float64Array(
    header.length + sim.cars.length * fields.length,
  )
  const driver = {}
  function advance(ticks, controls) {
    for (let i = 0; i < 6; i++) driver[inputFields[i]] = controls[i]
    options.assist = controls[6]
    options.auto = controls[7]
    options.brakeHelp = controls[10]
    options.energy = controls[11]
    options.response = controls[12]
    if (controls[13]) sim.box(controls[13])
    if (controls[8]) sim.shift(controls[8])
    const recovered = controls[9] && sim.recover()
    for (let i = 0; i < ticks && !sim.finished; i++) sim.tick(driver)
    output.set([
      sim.countdown,
      sim.elapsed,
      sim.finished,
      sim.laps,
      sim.solo,
      sim.cars.length,
      recovered,
      0,
      0,
      0,
      0,
      sim.yellow,
      sim.yellowS,
      sim.green,
      sim.flagMask,
      sim.free,
      sim.qualifying,
    ])
    let k = header.length
    for (const car of sim.cars)
      for (const name of fields) output[k++] = car[name] ?? 0
    return output
  }
  // Optional terminal query, independent of the v5 live packet.
  advance.finishTable = sim.finishTable
  advance.configure = (bias, map) => configure(sim.player, bias, map)
  const dashboard = new Float64Array(
    conditions.length + sim.cars.length * instruments.length,
  )
  advance.telemetry = () => {
    let k = 0
    for (const key of conditions) dashboard[k++] = sim[key]
    for (const c of sim.cars)
      for (const key of instruments) dashboard[k++] = c[key] ?? 0
    return dashboard
  }
  return advance
}
export function session(options, emit = () => {}, make = makeKernel) {
  const events = [],
    incidents = []
  const run = make(
    setupPacket(options),
    (event, arg) => events.push([event, arg]),
    options.chapter,
  )
  const persistent = options.damage !== 0
  run.configure?.(options.bias, options.engineMap)
  const controls = new Float64Array(inputFields.length)
  const hands = driverMotion()
  const grid = entryList(options.paint)
  const log = cornerLog()
  const r = { incidents, cars: [], order: [], corners: log.completed }
  let accumulator = 0,
    request = 0
  function read(frame) {
    const lastTime = r.elapsed || 0
    const dash = run.telemetry?.()
    let k = 0
    if (dash) for (const key of conditions) r[key] = dash[k++]
    for (let i = 0; i < header.length; i++) r[header[i]] = frame[i]
    let offset = header.length
    for (let i = 0; i < r.count; i++) {
      const id = frame[offset],
        entry = grid[id]
      const car = (r.cars[i] ??= {
        name: entry[0],
        color: entry[1],
        contacts: noContacts,
      })
      const previousPit = car.pit
      for (let key of fields) car[key] = frame[offset++]
      if (dash) for (const key of instruments) car[key] = dash[k++]
      if (car.pit === 1 && previousPit !== 1) {
        car.oldWear = car.wear
        car.oldTemperature = car.temperature
      }
      wheelMotion(car, r.elapsed - lastTime)
      // v6 already carries the serviced wing's state. Mirror the transition
      // during the stopped interval, including AI garages and delayed release.
      if (car.pit === 2 && car.pitWing && !car.front && !(car.broken & 3))
        replaceWing(car)
      if (id === 7) r.player = car
      r.order[car.rank - 1] = car
    }
    for (let [type, data] of events) {
      if (type === 'pitEntry') r.firstBoxLap ??= r.player.laps + 1
      if (type === 'collision') {
        // Multiple impacts may arrive in one batch. Match by id rather
        // than packet row because the solo driver occupies row zero.
        if (persistent && data.contacts)
          for (let i = 0; i < data.contacts.length; i++) {
            const car = r.cars.find((c) => c.id === data.ids[i])
            if (car) keepContact(car, data.contacts[i])
          }
        incidents.push(data)
        if (incidents.length > 100) incidents.shift()
      }
      emit(type, data)
    }
    events.length = 0
  }
  r.update = (dt, driver) => {
    accumulator += Math.max(0, Math.min(0.1, dt)) * 120
    const n = Math.floor(accumulator + 1e-8)
    accumulator -= n
    for (let i = 0; i < 6; i++) controls[i] = driver[inputFields[i]] || 0
    controls[6] = options.assist ?? 2
    controls[7] = options.auto || 0
    controls[8] = request
    request = 0
    controls[9] = 0
    controls[10] = options.brakeHelp ?? +(controls[6] > 0)
    controls[11] = options.energy ?? 0
    controls[12] = options.response ?? 1
    run.configure?.(driver.brakeBias, driver.engineMap)
    read(run(n, controls))
    hands.move(r.player, n / 120, driver.boost)
    if (n && r.elapsed > 0) log.record(r.cars)
  }
  r.finishTable = () => {
    if (!r.finished || r.solo || !r.player.finish) return r.order
    return run.finishTable?.() ?? r.order
  }
  r.shift = (d) => {
    request = d
  }
  r.box = (command = 1) => {
    controls[8] = controls[9] = 0
    controls[13] = command
    const requested = r.player.requested
    read(run(0, controls))
    if (requested !== r.player.requested) hands.box()
    controls[13] = 0
  }
  r.recover = () => {
    controls[8] = 0
    controls[9] = 1
    read(run(0, controls))
    return !!r.recovered
  }
  r.update(0, {})
  return r
}

// Local play uses one 120 Hz world, not a pair of synchronised races.
// It is deliberately separate from the single-input version 6 ABI. The
// shared physics receives two independent command streams before each tick.
export function localSession(options = {}, emit = () => {}) {
  const validTeam = (id) => Number.isInteger(id) && id >= 0 && id < 6
  const paint = validTeam(options.paint) ? options.paint : 0
  const paint2 =
    validTeam(options.paint2) && options.paint2 !== paint
      ? options.paint2
      : (paint + 1) % 6
  const primary = {
    paint,
    laps: [1, 3, 5].includes(options.laps) ? options.laps : 3,
    duel: !!options.duel,
    difficulty: options.difficulty ?? 1,
    seed: options.seed ?? 1,
    damage: options.damage ?? 1,
    intense: options.intense,
    strategy: options.strategy,
    weather: options.weather,
    compound: options.compound ?? 1,
    manual: options.manual ?? 0,
    bias: options.bias ?? 56,
    engineMap: options.engineMap ?? 1,
  }
  const second = {
    paint: paint2,
    compound: options.compound2 ?? primary.compound,
    manual: options.manual2 ?? primary.manual,
    bias: options.bias2 ?? primary.bias,
    engineMap: options.engineMap2 ?? primary.engineMap,
    weather: primary.weather,
  }
  // Flush after the entire frame. Both views and their haptics see exactly
  // the same incident and the updated standings, even on a photo finish.
  const events = []
  const r = race(
    primary,
    (type, arg, seat) => {
      if (type === 'collision') {
        const index = arg.ids.indexOf(r.player2.id)
        arg.player2 = index >= 0
        arg.playerSide2 = index < 0 ? 0 : index ? -arg.side : arg.side
        arg.seats = r.players
          .filter((c) => arg.ids.includes(c.id))
          .map((c) => c.seat)
      }
      events.push([type, arg, seat])
    },
    7,
    second,
  )
  const flush = () => {
    if (!events.length) return
    for (const [type, arg, seat] of events.splice(0)) emit(type, arg, seat)
  }
  const hands = r.players.map((p) => {
    const motion = driverMotion()
    motion.move(p, 0, false)
    return motion
  })
  const box = r.box,
    advance = r.tick,
    end = r.endRace
  r.box = (command = 1, seat = 0) => {
    const p = r.players[seat]
    const requested = p?.requested
    box(command, seat)
    if (requested !== p?.requested) hands[seat].box()
    flush()
  }
  r.endRace = () => {
    end()
    flush()
  }
  r.count = r.cars.length
  const log = cornerLog()
  r.corners = log.completed
  for (const c of r.cars) wheelMotion(c, 0)
  let accumulator = 0
  r.update = (dt, driver = {}, driver2 = {}) => {
    if (r.finished || !Number.isFinite(dt)) return
    accumulator += Math.max(0, Math.min(0.1, dt)) * 120
    const ticks = Math.floor(accumulator + 1e-8)
    accumulator -= ticks
    if (!ticks) return
    // Pausing may change aids. An explicit zero (e.g. a disconnected
    // gamepad suppressing auto-throttle) must override the shared setup.
    primary.assist = driver.assist ?? options.assist ?? 2
    primary.auto = driver.auto ?? options.auto ?? 0
    primary.response = driver.response ?? options.response ?? 1
    primary.energy = driver.energy ?? options.energy ?? 0
    primary.brakeHelp =
      driver.brakeHelp ?? options.brakeHelp ?? +(primary.assist > 0)
    second.assist = driver2.assist ?? options.assist2 ?? options.assist ?? 2
    second.auto = driver2.auto ?? options.auto2 ?? options.auto ?? 0
    second.response =
      driver2.response ?? options.response2 ?? options.response ?? 1
    second.energy = driver2.energy ?? options.energy2 ?? options.energy ?? 0
    second.brakeHelp =
      driver2.brakeHelp ??
      options.brakeHelp2 ??
      options.brakeHelp ??
      +(second.assist > 0)
    for (let i = 0; i < ticks && !r.finished; i++) {
      advance(driver, driver2)
      hands[0].move(r.player, 1 / 120, driver.boost)
      hands[1].move(r.player2, 1 / 120, driver2.boost)
      if (r.elapsed > 0)
        for (const c of r.cars) if (!c.finish) wheelMotion(c, 1 / 120)
    }
    if (r.elapsed > 0) log.record(r.cars)
    flush()
  }
  r.tick = (driver, driver2) => r.update(1 / 120, driver, driver2)
  return r
}
