import { wheelMenu } from './wheel-menu.js'
import { storyView } from './story-view.js'
import {
  seasonRound,
  seasonScreen,
  saveGrid,
  saveRound,
} from './championship.js'
import { route } from './circuits.js'
import {
  layout,
  distances,
  circuitNames,
  medals,
  length,
} from './course-data.js'
import { cameraWheel } from './camera-wheel.js'
import { qualify } from './weekend.js'
import { entryList } from './race.js'
import { failures, corners } from './damage.js'
import { controller } from './pads.js'
import { pedalTravel } from './pedal-travel.js'
import { $, $$, icon, setupIcons } from './ui.js'
import { colors, names } from './car.js'
import { medal } from './race.js'
import { format } from './hud.js'
const mobile = matchMedia('(pointer:coarse)').matches
const unassisted = {
  assist: 0,
  brakeHelp: 0,
  line: 0,
  auto: 0,
  manual: 1,
  energy: 0,
}
export const options = {
  ...unassisted,
  music: 70,
  battleMusic: 0,
  effects: 85,
  engineer: 2,
  breath: 1,
  engineMap: 1,
  weather: 0,
  scenes: 1,
  seat: 0,
  quali: 0,
  rumble: 1,
  intense: 0,
  strategy: 0,
  deadzone: 0.105,
  laps: 3,
  difficulty: 1,
  response: 1,
  compound: 1,
  bias: 56,
  damage: 1,
  solo: 0,
  motion: 1,
  quality: mobile ? 1 : 2,
  resolution: 0,
  frameTarget: 60,
  frameMeter: 0,
  fixedPixels: 0,
  sound: 1,
  camera: 1,
  paint: 0,
}
try {
  let data = JSON.parse(localStorage.getItem('apex-riviera-v4'))
  if (data) Object.assign(options, data)
  else {
    const legacy = JSON.parse(localStorage.getItem('apex-riviera-v3'))
    if (legacy) Object.assign(options, legacy)
  }
} catch {}
if (options.music > 0 && options.music <= 3)
  options.music = [0, 35, 70, 100][options.music]
options.layout = layout
const distance = Math.ceil(305000 / length)
if (!globalThis.APEX_STORY && options.laps > 12)
  options.laps = layout ? distance : 12
const runLabel = () =>
  options.solo === 2
    ? 'Free drive'
    : options.solo
      ? 'Time trial'
      : options.quali
        ? 'Qualify'
        : 'Start race'
let beforeSeason = null
function save() {
  try {
    localStorage.setItem(
      'apex-riviera-v4',
      JSON.stringify({ ...options, ...beforeSeason }),
    )
  } catch {}
}
export const views = ['Chase', 'Cockpit', 'Nose', 'T-cam']
const maps = circuitNames.map((_, id) => {
  const pts = route(id).getSpacedPoints(128)
  const max = Math.max(...pts.map((p) => p.x)),
    low = Math.min(...pts.map((p) => p.z)),
    high = Math.max(...pts.map((p) => p.z))
  const path = pts.map((v) => v.x.toFixed(1) + ',' + v.z.toFixed(1)).join(' ')
  return (
    '<svg aria-hidden="true" viewBox="-33 ' +
    (low - 32) +
    ' ' +
    (max + 66) +
    ' ' +
    (high - low + 64) +
    '"><polyline points="' +
    path +
    '" stroke-width="38" stroke-linejoin="round"/></svg>'
  )
})
export function controls(api) {
  setupIcons(api.badges)
  const pedals = pedalTravel()
  const dash = wheelMenu(api, options)
  const keys = new Set(),
    overlay = $('#overlay'),
    cont = $('#contents')
  let modal = '',
    active = false,
    results
  function clearInput() {
    keys.clear()
    pedals.reset()
  }
  function resizePaint(i) {
    options.paint = i
    api.paint(i)
    $$('#palette button').forEach((el, j) => {
      el.classList.toggle('active', i === j)
      el.setAttribute('aria-pressed', i === j)
    })
    $('#paintLabel').textContent = names[i]
    save()
  }
  $$('#palette button').forEach((el, i) => (el.onclick = () => resizePaint(i)))
  const stage = $('#home'),
    zoom = $('#zoom')
  const orbit = { active: false, studio: true }
  function lighting(studio) {
    orbit.studio = studio
    $('#booth').setAttribute('aria-pressed', studio)
    $('#daylight').setAttribute('aria-pressed', !studio)
  }
  $('#booth').onclick = () => lighting(true)
  $('#daylight').onclick = () => lighting(false)
  $('#snapshot').onclick = () => {
    orbit.save = true
  }
  function inspect(enabled) {
    // A held accelerator on the way out of a race must not zoom the
    // inspector before the player has touched its controls.
    orbit.triggerReady = false
    orbit.save = false
    Object.assign(orbit, { active: enabled, theta: 0.688, phi: 0.219, zoom: 1 })
    stage.classList.toggle('inspect', enabled)
    $('.tools').hidden = enabled
    zoom.value = 1
    document.activeElement.blur()
  }
  $('#inspect').onclick = () => inspect(true)
  $('#leave').onclick = () => inspect(false)
  zoom.oninput = () => (orbit.zoom = +zoom.value)
  stage.addEventListener(
    'wheel',
    (e) => {
      if (!orbit.active) return
      e.preventDefault()
      zoom.value =
        orbit.zoom * Math.exp(-Math.max(-200, Math.min(200, e.deltaY)) * 0.0017)
      orbit.zoom = +zoom.value
    },
    { passive: false },
  )
  let drag
  stage.onpointerdown = (e) => {
    if (!orbit.active || !e.isPrimary || e.target.closest('button, .foot'))
      return
    stage.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, theta: orbit.theta, phi: orbit.phi }
  }
  stage.onpointermove = (e) => {
    if (!drag || !e.isPrimary || !stage.hasPointerCapture(e.pointerId)) return
    orbit.theta = drag.theta + ((e.clientX - drag.x) * 5) / innerWidth
    orbit.phi = Math.min(
      1.43,
      Math.max(0.002, drag.phi + ((e.clientY - drag.y) * 1.9) / innerHeight),
    )
  }
  stage.onlostpointercapture = () => (drag = null)
  function refresh() {
    $('#trackSize').textContent = (length / 1000).toFixed(2) + ' km'
    $('#variant').textContent = ' / ' + circuitNames[layout]
    $('#drivers').textContent = options.solo ? 'Solo' : '12 drivers'
    $('#startLabel').textContent = runLabel()
    $('#free').hidden = options.solo === 2
    $('#lapCount').textContent =
      options.solo === 2
        ? 'Open laps'
        : options.solo
          ? '1 lap'
          : options.laps + (options.laps === 1 ? ' lap' : ' laps')
    $('.sound').innerHTML = icon(options.sound ? 'sound' : 'mute')
    $('.sound').title = options.sound ? 'Mute (M)' : 'Sound on (M)'
    save()
  }
  let screenReturn = '',
    warning = '',
    grid,
    sessionMode,
    lastGrid
  const wheel = cameraWheel(
    close,
    () => {
      warning = ''
      if (active) {
        modal = 'pause'
        close()
      } else start()
    },
    (msg) => {
      warning = msg
      if (active) {
        if (!modal) pause()
        if (modal === 'pause') open('pause')
      }
    },
  )
  function openWheel() {
    if (wheel.active()) {
      wheel.stop()
      if (modal) open(modal)
      return
    }
    if (active && !modal) pause()
    screenReturn = modal
    open('wheel')
  }
  $('#camWheel').onclick = $('#wheelStatus').onclick = openWheel
  let season = null,
    savedOutcome = false
  let chapter = null
  const story = storyView(runStory, api.cinemaStory)
  function runStory(m) {
    chapter = m
    const locked = [
      'paint',
      'solo',
      'quali',
      'weather',
      'compound',
      'strategy',
      'difficulty',
      'laps',
    ]
    beforeSeason = Object.fromEntries(locked.map((k) => [k, options[k]]))
    Object.assign(options, {
      solo: 0,
      quali: +!!m.quali,
      weather: m.weather,
      compound: m.compound,
      strategy: +!!m.stop,
      difficulty: m.difficulty,
      laps: m.laps,
    })
    resizePaint(0)
    start(false, m.grid ? 0 : 3, m.grid)
  }
  function backToStory() {
    home()
    story.resume()
  }
  function openSeason() {
    if (active) home()
    open('championship')
  }
  function runRound() {
    const next = seasonRound()
    if (!next) return openSeason()
    if (layout !== next.layout) {
      try {
        sessionStorage.setItem('apex-start-round', '1')
        localStorage.setItem('apex-circuit', String(next.layout))
      } catch {}
      location.hash = String(next.layout)
      location.reload()
      return
    }
    season = next
    const { paint, laps, difficulty } = next
    beforeSeason = {
      paint: options.paint,
      laps: options.laps,
      difficulty: options.difficulty,
      solo: options.solo,
      strategy: options.strategy,
      weather: options.weather,
      compound: options.compound,
      engineMap: options.engineMap,
    }
    Object.assign(options, {
      laps,
      difficulty,
      solo: 0,
      strategy: 1,
      weather: next.weather,
    })
    resizePaint(paint)
    visitGarage(next.grid ?? null)
  }
  function visitGarage(order) {
    modal = ''
    overlay.hidden = $('#home').hidden = $('.tools').hidden = true
    api.weekend.arrive(
      season,
      order,
      (tyre, map) => {
        options.compound = tyre
        options.engineMap = map
        start(false, order ? 0 : 3, order)
      },
      () => {
        home()
        openSeason()
      },
    )
  }
  // A quick race is independent of saved qualifying and championship grids.
  function quickRace(laps) {
    Object.assign(options, { solo: 0, laps, quali: 0, strategy: 0 })
    refresh()
    start(false, 0)
  }
  for (const laps of [3, 5]) {
    const button = $('#race' + laps)
    if (button) button.onclick = () => quickRace(laps)
  }
  $('#splitRace').onclick = api.openLocal
  $('#champ').onclick = openSeason
  $('#free').onclick = () => {
    options.solo = 2
    refresh()
    start()
  }
  function home() {
    if (beforeSeason) {
      Object.assign(options, beforeSeason)
      beforeSeason = null
      resizePaint(options.paint)
    }
    season = chapter = null
    wheel.stop()
    warning = ''
    grid = lastGrid = null
    active = false
    overlay.classList.remove('dnf')
    modal = ''
    clearInput()
    overlay.hidden = $('#hud').hidden = true
    $('#home').hidden = $('.tools').hidden = false
    api.home()
    refresh()
  }
  let practice = false
  const qualifyHere = (time) =>
    qualify(
      season || chapter
        ? { ...options, seed: (chapter || season).seed }
        : options,
      time,
    )
  function start(
    trial = false,
    mode = options.solo === 0 && options.quali ? 3 : options.solo,
    gridOrder = null,
  ) {
    if (mode === 3) grid = null
    dash.reset()
    sessionMode = mode
    lastGrid = gridOrder
    warning = ''
    practice = trial === true
    if (orbit.active) inspect(false)
    modal = ''
    active = true
    overlay.classList.remove('dnf')
    clearInput()
    document.activeElement.blur()
    overlay.hidden = $('#home').hidden = $('.tools').hidden = true
    $('#hud').classList.remove('clean')
    $('#hud').hidden = false
    $('#paddles').hidden = !options.manual
    api.start(practice, {
      solo: mode,
      ...(season ? { seed: season.seed } : {}),
      ...(chapter ? { seed: chapter.seed, chapter } : {}),
      grid: gridOrder || undefined,
      gridSlot: gridOrder ? gridOrder.indexOf(7) : 7,
    })
    // Reapply the planned stop on restarts. In showers keep the
    // engineer's automatic compound choice until the driver overrides it.
    if (season && gridOrder && mode === 0 && options.weather !== 3) {
      const next = options.compound === 0 ? 1 : 0
      for (let i = 0; i < 3 && api.current().nextTyre !== next; i++)
        api.session().box(2)
    }
  }
  function close() {
    if (modal === 'wheel') {
      wheel.stop()
      if (screenReturn) return open(screenReturn)
    }
    if (modal === 'laps' || modal === 'classification')
      return open(api.session().finished ? 'end' : 'pause')
    if (modal === 'end') return
    if (modal === 'corners')
      return open(api.session().finished ? 'end' : 'pause')
    if (modal === 'tune') {
      open('setup')
      return
    }
    if (active && modal !== 'pause') {
      open('pause')
      return
    }
    modal = ''
    overlay.hidden = true
    clearInput()
    if (active) api.resume()
  }
  let replaying = false
  function stopReplay() {
    clearInput()
    replaying = false
    api.replay(false)
    overlay.hidden = false
    if (modal === 'end') $('#hud').hidden = true
  }
  function replay(reel = false) {
    if (!api.replay(true, reel === true)) return
    clearInput()
    replaying = true
    $('#replay').classList.remove('clean')
    overlay.hidden = true
  }
  $('#exitReplay').onclick = stopReplay
  function pause() {
    clearInput()
    if (api.weekend.active()) return
    if (api.inScene()) {
      api.skipScene()
      if (modal === 'end') return
    }
    if (replaying) {
      stopReplay()
      return
    }
    if (active && !modal) {
      api.pause()
      open('pause')
      if (pad.state.name) focusPad(0)
    }
  }
  function full() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else if (document.documentElement.requestFullscreen)
      document.documentElement.requestFullscreen().catch(() => {})
  }
  if (!document.documentElement.requestFullscreen) $('.full').hidden = true
  $('.full').onclick = full
  function view() {
    options.camera = (options.camera + 1) % views.length
    save()
    if (active) api.view()
  }
  function toggle() {
    options.sound = 1 - options.sound
    refresh()
    api.audio()
  }
  $('.sound').onclick = toggle
  $('#start').onclick = start
  $('#practice').onclick = () => start(true)
  $('#callPit').onclick = () => api.session().box()
  $('#chooseTyre').onclick = () => api.session().box(2)
  $('#close').onclick = close
  $('#pause').onclick = pause
  $('#view').onclick = view
  for (let id of ['guide', 'settings', 'setup'])
    $('#' + id).onclick = () => open(id)
  function open(name, selectedTurn) {
    clearInput()
    focusRow = 0
    modal = name
    overlay.dataset.page = name
    $('article').scrollTop = 0
    overlay.hidden = false
    $('#heading').textContent = {
      championship: 'Championship',
      wheel: 'Camera wheel',
      laps: 'Lap analysis',
      classification: 'Race classification',
      guide: 'Controls',
      tune: 'Car setup',
      setup: 'Race setup',
      settings: 'Settings',
      pause: 'Race paused',
      corners: 'Corner data',
      end: results?.player.retired
        ? 'Retired'
        : results?.solo
          ? 'Time trial'
          : results?.player.rank === 1
            ? 'Victory'
            : 'Race complete',
    }[name]
    if (name === 'end' && results.qualifying)
      $('#heading').textContent = 'Starting grid'
    if (name === 'end' && results.free) $('#heading').textContent = 'Free drive'
    if (name === 'pause' && api.session().free)
      $('#heading').textContent = 'Free drive'
    if (name === 'end' && practice) $('#heading').textContent = 'Pit practice'
    $('#close').hidden = name === 'end'
    cont.replaceChildren()
    function row(label, k, labels, values) {
      let e = document.createElement('div')
      e.className = 'row'
      e.innerHTML =
        '<span class="segmentTitle">' + label + '</span><div class="seg"></div>'
      labels.forEach((l, i) => {
        let b = document.createElement('button')
        b.textContent = l
        let v = values ? values[i] : i
        b.classList.toggle('selected', options[k] === v)
        b.onclick = () => {
          if (k === 'layout') {
            if (v === layout) return
            try {
              localStorage.setItem('apex-circuit', String(v))
              sessionStorage.setItem('apex-reopen-setup', '1')
            } catch {}
            location.hash = String(v)
            location.reload()
            return
          }
          options[k] = v
          if (k === 'weather' && v !== 3 && options.compound > 2)
            options.compound = 1
          refresh()
          if (
            ['quality', 'frameTarget', 'resolution', 'fixedPixels'].includes(k)
          )
            api.resize()
          if (k === 'sound') api.audio()
          if (k === 'music') api.music()
          const top = $('article').scrollTop
          open(name)
          $('article').scrollTop = top
        }
        e.lastElementChild.append(b)
      })
      cont.append(e)
      if (k === 'layout') {
        e.classList.add('routePicker')
        e.querySelectorAll('button').forEach((button, id) => {
          const label = document.createElement('span')
          label.textContent = button.textContent
          button.innerHTML = maps[id]
          button.append(label)
        })
      }
    }
    function level(label, key, normal) {
      const line = document.createElement('label')
      line.className = 'row levelRow'
      line.innerHTML =
        '<span class="segmentTitle">' +
        label +
        '</span><input type="range" aria-label="' +
        label +
        '" min="0" max="100" step="5"><output></output>'
      const meter = line.querySelector('input'),
        readout = line.lastElementChild
      meter.value = options[key]
      readout.textContent = meter.value + '%'
      meter.oninput = () => {
        options[key] = Number(meter.value)
        readout.textContent = meter.value + '%'
        save()
        api.music()
      }
      meter.ondblclick = () => {
        meter.value = normal
        meter.oninput()
      }
      cont.append(line)
    }
    function action(label, fn, primary = false) {
      let b = document.createElement('button')
      b.className = primary ? 'primary' : 'ghost'
      b.innerHTML = primary
        ? '<span>' + label + icon('arrows') + '</span>'
        : label
      b.onclick = fn
      cont.append(b)
    }
    function para(text) {
      let e = document.createElement('p')
      e.textContent = text
      cont.append(e)
    }
    function report(c) {
      const list = document.createElement('section')
      list.className = 'report'
      const pct = (d) => Math.round(d * 100) + '%'
      const meters = [
        ['Front wing', c.front],
        ['Rear wing', c.rear],
        ['Floor', c.floor],
        ['Gearbox', c.gearbox],
        ['Cooling', c.cooling],
        ['Chassis', c.hull],
        ...corners.map((k) => [k + ' suspension', c['link' + k]]),
        ...corners.map((k) => [k + ' air loss', c['loss' + k]]),
      ]
        .filter(([, v]) => v > 0.005)
        .sort((a, b) => b[1] - a[1])
      list.innerHTML =
        '<small>Damage report</small>' +
        meters
          .map(
            ([n, v]) =>
              '<div><span>' +
              n +
              '</span><i style="--level:' +
              pct(v) +
              ';--tone:' +
              (v > 0.79 ? '#ff334a' : '#ffb34a') +
              '"></i><b>' +
              pct(v) +
              '</b></div>',
          )
          .join('') +
        '<footer>Hardest impact &nbsp; ' +
        Math.round(c.impactKN) +
        ' kN &nbsp; · &nbsp; ' +
        Math.round(c.energyKJ) +
        ' kJ &nbsp; · &nbsp; est.</footer>'
      cont.append(list)
    }
    const steering = () =>
      row('Steering response', 'response', ['Fine', 'Normal', 'Quick'])
    const energy = () => row('ERS', 'energy', ['Manual', 'Race'])
    const cornerButton = () => {
      if (api.session()?.corners.length)
        action('Corner data', () => open('corners'))
    }
    const assist = () => {
      row('Steering assist', 'assist', ['Off', 'Sport', 'Full'])
      row('Brake assist', 'brakeHelp', ['Off', 'On'])
      row('Auto-throttle', 'auto', ['Off', 'On'])
      row('Racing line', 'line', ['Off', 'On'])
      para(
        [
          'You steer every corner with A / D or ← / →.',
          'Sport follows the bend. Steer to change lanes more quickly.',
          'Full follows the bend at your current offset. Steer to change your line.',
        ][options.assist] +
          (options.brakeHelp
            ? ' Brake assist slows for bends and traffic.'
            : ' Brake early and release as you turn.'),
      )
      if (!mobile)
        para(
          options.auto
            ? 'Auto-throttle accelerates when you release the pedals. Turn it off to coast.'
            : 'Hold ↑ to build throttle or ↓ to build brake pressure. Release to coast. W and S apply full input.',
        )
    }
    function dataTable(labels, items) {
      const table = document.createElement('table')
      table.className = 'trace'
      const head = table.createTHead().insertRow()
      for (const label of labels) {
        const th = document.createElement('th')
        th.textContent = label
        head.append(th)
      }
      const body = table.createTBody()
      for (const [mine, ...values] of items) {
        const tr = body.insertRow()
        tr.classList.toggle('mine', !!mine)
        for (const value of values) tr.insertCell().textContent = value
      }
      cont.append(table)
    }
    if (name === 'championship') {
      seasonScreen(cont, options, {
        race: runRound,
        close,
        refresh: openSeason,
      })
      return
    }
    if (name === 'wheel') {
      wheel.open(cont, active ? 'Resume' : runLabel())
      $('#cameraOn').textContent = active
        ? 'Connect and resume'
        : 'Connect  ·  ' + runLabel()
      return
    }
    if (name === 'classification') {
      const r = api.session()
      const table = r.finished && r.finishTable ? r.finishTable() : r.order
      const peak = (c) => Math.round(c.peakSpeed * 3.6)
      const fastest = Math.max(
        0,
        ...table.filter((c) => c.id !== r.player.id).map(peak),
      )
      para(
        'Peak speed in km/h  ·  You ' +
          peak(r.player) +
          '  ·  Fastest rival ' +
          fastest,
      )
      dataTable(
        ['Pos', 'Driver', 'Grid', 'Best', 'Peak', 'Stops', 'Status'],
        table.map((c) => [
          c.id === r.player.id,
          c.rank,
          c.name,
          c.gridSlot + 1,
          c.best ? format(c.best) : '—',
          peak(c) || '—',
          c.stops,
          c.timedOut
            ? 'NC'
            : c.retired
              ? 'DNF'
              : c.finish
                ? format(c.finish)
                : c.pit
                  ? 'Pit'
                  : 'Lap ' + (c.laps + 1),
        ]),
      )
      para(
        r.finished
          ? r.player.retired
            ? 'Order at retirement. Retired cars earn no points.'
            : 'Final classification including time penalties.'
          : 'Live standings · Ordered by track position and laps completed.',
      )
      action('Back', close, true)
      return
    }
    if (name === 'laps') {
      const r = api.session(),
        t = r.trace
      dataTable(
        ['Lap', 'S1', 'S2', 'S3', 'Time'],
        t.laps
          .slice(-100)
          .reverse()
          .map((x) => [
            x === t.best,
            x.lap,
            ...x.parts.map((s) => s.toFixed(3)),
            x.invalid ? x.invalid : format(x.time),
          ]),
      )
      para(
        'Sector times in seconds. Your best clean lap is highlighted. Pit laps and laps with a recovery or barrier contact are excluded from the comparison.',
      )
      action('Back', close, true)
      return
    }
    if (name === 'setup') {
      row('Session', 'solo', ['Grand Prix', 'Time trial', 'Free drive'])
      row(
        'Circuit',
        'layout',
        circuitNames.map(
          (v, i) => (i === 1 ? 'GP' : v) + ' ' + distances[i].toFixed(2),
        ),
      )
      row('Conditions', 'weather', ['Clear', 'Sunset', 'Rain', 'Dynamic'])
      if (options.weather === 3)
        para(
          'Dry start with showers on the way. Watch surface water in the wheel menu (I). Use T to select intermediates or wets before calling the pit crew.',
        )
      if (options.weather === 2)
        para(
          'Wet asphalt reduces grip for the whole field. Brake early and avoid the painted curbs.',
        )
      if (!options.solo) {
        const laps = layout ? [1, 3, 5, 12, distance] : [1, 3, 5, 12]
        row('Laps', 'laps', laps, laps)
        row('Starting grid', 'quali', ['P8', 'Qualifying'])
        if (options.quali)
          para(
            'One timed lap from a standing start sets the grid for all 12 drivers.',
          )
        if (options.laps >= 12)
          para(
            ((options.laps * length) / 1000).toFixed(1) +
              ' km · Fuel load and tyre wear change as you drive. Plan stops before your tires lose grip.',
          )
      }
      if (!options.solo) row('Rivals', 'difficulty', ['Club', 'Pro', 'Elite'])
      if (!options.solo) {
        row('Battles', 'intense', ['Race', 'Intense'])
        if (options.laps > 1)
          row('Pit strategy', 'strategy', ['Free', 'One stop'])
      }
      assist()
      if (
        Object.keys(unassisted).some((key) => options[key] !== unassisted[key])
      ) {
        action('Turn off all assists · Manual gears & ERS', () => {
          const top = $('article').scrollTop
          Object.assign(options, unassisted)
          refresh()
          open('setup')
          $('article').scrollTop = top
        })
      }
      if (!options.solo && options.laps > 1)
        para(
          'On the approach to the pit straight, look right for the blue PIT IN lane. Steer across its line or press B before the split for automatic entry. T selects tires. ' +
            (options.strategy
              ? 'Make one stop before your final lap or receive a 25 s time penalty.'
              : 'Rivals plan pit stops. Your stop is optional.'),
        )
      if (options.solo === 2)
        para(
          'An empty track with unlimited laps. Press B to pit. Pause to review sector times, restart or return to the garage.',
        )
      if (options.solo === 1)
        para(
          'Standing start  ·  Gold ' +
            format(medals[0]) +
            '  ·  Silver ' +
            format(medals[1]) +
            '  ·  Bronze ' +
            format(medals[2]),
        )
      const tune = document.createElement('button')
      tune.className = 'configure'
      tune.innerHTML =
        icon('tune') +
        'Car setup <span>' +
        ['Soft', 'Medium', 'Hard', 'Intermediate', 'Wet'][options.compound] +
        ' · ' +
        ['Automatic', 'Manual', 'Paddles'][options.manual] +
        ' &nbsp; ›</span>'
      tune.onclick = () => open('tune')
      cont.append(tune)
      action(options.solo === 1 ? 'Start time trial' : runLabel(), start, true)
      action('Camera wheel', openWheel)
      action('Championship', openSeason)
    } else if (name === 'tune') {
      row(
        'Tires',
        'compound',
        options.weather === 3
          ? ['Soft', 'Medium', 'Hard', 'Inter', 'Wet']
          : ['Soft', 'Medium', 'Hard'],
      )
      row('Engine map', 'engineMap', ['Save', 'Race', 'Attack'])
      para(
        'Use Attack in short bursts. Overheating can end your race. Open the wheel menu with I or D-pad down to adjust power and brake bias.',
      )
      row('Front brake bias', 'bias', ['53%', '56%', '59%'], [53, 56, 59])
      row('Gearbox', 'manual', ['Auto', 'Manual', 'Paddles'])
      energy()
      steering()
      row('Damage', 'damage', ['Visual only', 'Full'])
      para(
        [
          'Softs warm quickly and have the most grip. They wear faster.',
          'Mediums balance initial grip and wear over longer runs.',
          'Hards take longer to warm up and last the longest.',
          'Intermediates clear light standing water. Switch back to slicks on a drying line.',
          'Wet tyres shed deep water. Move to intermediates as the rain eases.',
        ][options.compound],
      )
      para('More front brake bias steadies the rear but can lock the fronts.')
      para(
        [
          'Shift manually to take over. G or a left stick click restores Auto.',
          'You shift both ways. Use Q / E or the shoulder buttons. The gearbox blocks unsafe downshifts.',
          'Shift up with E or the right shoulder button. The gearbox shifts down as you slow.',
        ][options.manual],
      )
      para(
        options.energy
          ? 'Race deploys ERS on fast straights and saves about 24% for overtaking.'
          : 'Hold Space, A or Cross to deploy battery power.',
      )
      if (!options.assist)
        para('Fine softens short taps. Quick turns the wheel faster.')
      para(
        options.damage
          ? 'Hits can damage the car or end your race. Recovery keeps damage.'
          : 'Impacts still slow and spin the car. Wings stay attached and handling recovers after contact.',
      )
      action('Back to race setup', () => open('setup'), true)
    } else if (name === 'settings') {
      row('Sound', 'sound', ['Off', 'On'])
      level('Effects', 'effects', 85)
      level('Music', 'music', 70)
      row('Race engineer', 'engineer', ['Off', 'Captions', 'Story voice'])
      row('Helmet breathing', 'breath', ['Off', 'On'])
      row('Race music', 'battleMusic', ['Events', '+ Battles', 'Continuous'])
      row('Cutscenes', 'scenes', ['Off', 'Short', 'Full'])
      para(
        'Events plays music for scenes and pit stops. + Battles adds music for position fights and the final lap. Continuous keeps it playing and builds intensity as you race.',
      )
      row('Vibration', 'rumble', ['Off', 'On'])
      row(
        'Stick dead zone',
        'deadzone',
        ['5%', '10%', '16%'],
        [0.05, 0.105, 0.16],
      )
      steering()
      para(
        'With steering assist off, Fine softens small movements. All three settings allow full steering travel.',
      )
      row('Graphics', 'quality', ['Low', 'High', 'Ultra'])
      if (options.quality === 2) {
        row('Render scale', 'fixedPixels', ['Adaptive', 'Fixed'])
        para(
          options.fixedPixels
            ? 'Fixed holds full resolution within the pixel budget. Frame rate can drop in heavy traffic.'
            : 'Adaptive adjusts resolution to meet the frame target. Ultra keeps 4× anti-aliasing, reflections and visor effects.',
        )
      }
      if (options.quality === 2 && !mobile)
        row('Pixel budget', 'resolution', ['Auto', '1440p', '4K'])
      row('Frame target', 'frameTarget', ['60', '90', '120'], [60, 90, 120])
      row('Frame meter', 'frameMeter', ['Off', 'On'])
      para(
        'Targets adapt to the display. The pixel budget sets an upper limit within the native screen size.',
      )
      row('Camera', 'camera', views)
      row(
        'Seat height',
        'seat',
        ['Low', '−2', 'Std', '+2', 'High'],
        [-4, -2, 0, 2, 4],
      )
      para(
        'Cockpit only. Press [ or ] while driving for 1 cm steps. Low and High adjust by 4 cm.',
      )
      action(
        wheel.active() ? 'Switch camera wheel off' : 'Camera wheel',
        openWheel,
      )
      para(
        'Skip a scene with Space, Enter, A or Cross. Camera-wheel starts go straight to the track.',
      )
      row('Camera motion', 'motion', ['Reduced', 'Full'])
      if (active) {
        assist()
        energy()
      }
      action(active ? 'Back' : 'Done', close, true)
    } else if (name === 'guide') {
      for (let [a, b] of [
        ['Progressive throttle', '↑'],
        ['Progressive brake', '↓'],
        ['Full throttle / brake', 'W S'],
        ['Steer', 'A D ← →'],
        ['Request / cancel pit stop', 'B'],
        ['Cycle pit tires', 'T'],
        ['Shift down / up', 'Q E'],
        ['Return to automatic', 'G'],
        ['Drift while steering', 'Shift'],
        ['Electric boost', 'Space'],
        ['Wheel menu / next setting', 'I / U'],
        ['Adjust setting', ', .'],
        ['Visor tear-off', 'V'],
        ['Wheel menu on pad', 'D-pad ↓'],
        ['Next / adjust / tear-off', '↑ / ← → / Y △'],
        ['Change camera', 'C'],
        ['Lower / raise seat', '[ ]'],
        ['Camera wheel on / off', 'K'],
        ['Skip cutscene', 'Enter Space'],
        ['Look back', 'X'],
        ['Show or hide HUD', 'H'],
        ['Recover position', 'R'],
        ['Pause', 'Esc P'],
        ['Mute / fullscreen', 'M F'],
      ]) {
        let el = document.createElement('div')
        el.className = 'row'
        el.innerHTML =
          '<span>' +
          a +
          '</span><div>' +
          b
            .split(' ')
            .map((k) => '<kbd>' + k + '</kbd>')
            .join('') +
          '</div>'
        cont.append(el)
      }
      para(
        'Tap ↑ or ↓ for a light pedal input. Hold for full travel. Release ↑ to lift. Braking takes priority. Hold ↓ or S after stopping to reverse, then press ↑ or W to drive forward.',
      )
      para(
        'With steering assist off, tap to adjust your line or hold to turn tighter. Q shifts down and E shifts up. G switches to automatic for this race. In replay, C changes the view and P pauses.',
      )
      para(
        'Xbox / PS5  ·  RT / R2 accelerates and LT / L2 brakes. A / Cross boosts, B / Circle drifts, X / Square changes camera, Y / Triangle looks back. Click the right stick to reposition. Click the left stick for automatic gears. D-pad up calls the crew. Right changes tires. Menu / Options pauses.',
      )
      if (mobile)
        para(
          'Use the steering and pedal buttons. Tap the camera or pause icons for more controls.',
        )
      action('Back', close, true)
    } else if (name === 'corners') {
      const s = api.session()
      const n = selectedTurn ?? s.corners.length - 1
      const latest = s.corners[n]
      const solo = s.solo
      para(
        solo
          ? (s.free
              ? 'Free drive'
              : s.qualifying
                ? 'Qualifying'
                : 'Time trial') + '  ·  Latest turns first'
          : 'Lap ' +
              latest.lap +
              '  ·  Turn ' +
              String(latest.index).padStart(2, '0') +
              '  ·  Speeds in km/h',
      )
      if (!solo && s.corners.length > 1) {
        const nav = document.createElement('div')
        nav.className = 'turnNav'
        for (const dir of [-1, 1]) {
          const btn = document.createElement('button')
          btn.textContent = dir === -1 ? '‹ Previous turn' : 'Next turn ›'
          btn.disabled = !s.corners[n + dir]
          btn.onclick = () => {
            open('corners', n + dir)
            if (pad.state.name) focusPad(dir < 0 ? 0 : -2)
          }
          nav.append(btn)
        }
        cont.append(nav)
      }
      const table = document.createElement('table')
      table.className = 'trace'
      const head = table.createTHead().insertRow()
      for (const title of [
        solo ? 'Turn' : 'Driver',
        'Approach',
        'Min',
        'Brake',
        'Edge',
      ]) {
        const th = document.createElement('th')
        th.textContent = title
        head.append(th)
      }
      const body = table.createTBody()
      const write = (title, point, mine) => {
        let row = body.insertRow()
        row.classList.toggle('mine', mine)
        const data = point?.done
          ? [
              Math.round(point.entry * 3.6),
              Math.round(point.low * 3.6),
              Math.round(point.brake * 100) + '%',
              point.edge.toFixed(1) + ' m',
            ]
          : ['–', '–', '–', '–']
        for (const value of [title, ...data])
          row.insertCell().textContent = value
        if (point?.kerb && point.done)
          row.lastElementChild.classList.add('rodeCurb')
      }
      if (solo)
        for (const item of s.corners.slice().reverse())
          write(
            'T' + String(item.index).padStart(2, '0'),
            item.cars[7],
            item === latest,
          )
      else
        for (const c of s.order)
          write(c.name, latest.cars[c.id], c === s.player)
      cont.append(table)
      para(
        'Approach speed is sampled 80 m before the turn. Min is the lowest speed within 25 m of the turn. Brake shows peak brake pressure through that section.',
      )
      para(
        'Edge is the closest tire to the white line. Negative means it crossed the line. Amber marks curb contact.' +
          (solo ? ' Speeds in km/h.' : ' Dashes mark incomplete runs.'),
      )
      action('Back', close, true)
    } else if (name === 'pause') {
      if (warning) para(warning)
      action(
        api.session().free
          ? 'Resume drive'
          : api.session().qualifying
            ? 'Resume qualifying'
            : 'Resume race',
        close,
        true,
      )
      if (api.canReplay()) action('Trackside replay', replay)
      if (api.hasHighlights()) action('Race highlights', () => replay(true))
      if (!api.current()?.retired && !api.current()?.pit)
        action('Recover position', () => {
          api.recover()
          close()
        })
      const p = api.current()
      if (
        (!api.session().solo || api.session().free) &&
        !p.pit &&
        !p.retired &&
        api.session().laps > p.laps + 1
      ) {
        action(p.requested ? 'Cancel pit stop' : 'Box this lap', () => {
          api.session().box()
          open('pause')
        })
        action(
          'Next tires · ' +
            ['Soft', 'Medium', 'Hard', 'Intermediate', 'Wet'][p.nextTyre],
          () => {
            api.session().box(2)
            open('pause')
          },
        )
      }
      if (p?.fuelStart)
        para(
          'Fuel  ·  ' +
            p.fuel.toFixed(1) +
            ' kg     /     Stint lap ' +
            (p.stint + 1) +
            '     /     Tires ' +
            Math.round((1 - p.wear) * 100) +
            '%',
        )
      if (api.session().trace.laps.length)
        action('Lap analysis', () => open('laps'))
      if (!api.session().solo)
        action('Live standings', () => open('classification'))
      cornerButton()
      action(
        wheel.active() ? 'Switch camera wheel off' : 'Camera wheel',
        openWheel,
      )
      action('Settings', () => open('settings'))
      action('Controls', () => open('guide'))
      action(
        practice
          ? 'Restart practice'
          : api.session().solo
            ? 'Restart session'
            : 'Restart race',
        () => start(practice, sessionMode, lastGrid),
      )
      if (chapter) action('Back to story', backToStory)
      else action('Return to menu', home)
      const car = api.current()
      if (car)
        para('Top speed  ·  ' + Math.round(car.peakSpeed * 3.6) + ' km/h')
      if (car?.strikes) report(car)
    } else if (name === 'end') {
      let p = results.player
      if (chapter && !results.qualifying) {
        const place = p.retired
          ? 'DNF  ·  ' + failures[p.retired]
          : 'P' + p.rank + '   /   ' + results.cars.length
        para(chapter.title + '   ·   ' + place)
        para(chapter.goal)
        action('Story debrief', backToStory, true)
        if (api.hasHighlights()) action('Race highlights', () => replay(true))
        action('Race classification', () => open('classification'))
        if (results.trace.laps.length)
          action('Lap analysis', () => open('laps'))
        if (api.canReplay()) action('Trackside replay', replay)
        return
      }
      if (practice) {
        para(
          'Four tires fitted  ·  ' +
            ['Soft', 'Medium', 'Hard', 'Intermediate', 'Wet'][p.compound] +
            '  ·  ' +
            p.pitTime.toFixed(2) +
            ' s',
        )
        action('Practice again', () => start(true), true)
        if (api.canReplay()) action('Trackside replay', replay)
        action('Return to menu', home)
        return
      }
      if (results.qualifying) {
        grid ??= qualifyHere(p.finish)
        const roster = entryList(options.paint)
        const index = grid.findIndex((c) => c.id === 7)
        para(
          (p.finish ? format(p.finish) : 'No time') +
            '   ·   P' +
            (index + 1) +
            '   ·   ' +
            options.laps +
            (options.laps === 1 ? ' lap' : ' laps'),
        )
        action(
          'Start race  ·  P' + (index + 1),
          () =>
            season
              ? visitGarage(grid.map((c) => c.id))
              : start(
                  false,
                  0,
                  grid.map((c) => c.id),
                ),
          true,
        )
        dataTable(
          ['Grid', 'Driver', 'Lap', 'Gap'],
          grid.map((c, i) => [
            c.id === 7,
            i + 1,
            roster[c.id][0],
            isFinite(c.time) ? format(c.time) : 'No time',
            i && isFinite(c.time)
              ? '+' + (c.time - grid[0].time).toFixed(3)
              : '—',
          ]),
        )
        if (!season && !chapter) action('Qualify again', start)
        else if (season) action('Championship', openSeason)
        if (api.canReplay()) action('Trackside replay', replay)
        if (chapter) action('Back to story', backToStory)
        else action('Return to menu', home)
        return
      }
      if (p.retired) {
        overlay.classList.add('dnf')
        const why = document.createElement('div')
        why.className = 'reason'
        why.innerHTML = '<b>DNF</b>' + failures[p.retired]
        cont.append(why)
        report(p)
        if (api.canReplay())
          action(
            'Replay incident',
            () => {
              replay()
              if (!$('#jump').hidden) $('#jump').click()
            },
            true,
          )
        if (api.hasHighlights()) action('Race highlights', () => replay(true))
        cornerButton()
        if (results.trace.laps.length)
          action('Lap analysis', () => open('laps'))
        if (season) action('Championship standings', openSeason)
        else
          action('Restart session', () => start(false, sessionMode, lastGrid))
        action('Return to menu', home)
        return
      }
      let recordKey =
        (results.solo ? 'riviera-solo-best' : 'riviera-best') +
        (layout ? '-' + layout : '') +
        (options.weather === 2
          ? '-wet'
          : options.weather === 3
            ? '-changing'
            : '')
      let best = p.best,
        prior = 0
      try {
        prior = +localStorage.getItem(recordKey)
        if (!prior || best < prior)
          localStorage.setItem(recordKey, String(best))
      } catch {}
      para(
        results.solo
          ? 'Circuit d’Azur  ·  Solo run'
          : 'Riviera Grand Prix  ·  ' +
              options.laps +
              (options.laps === 1 ? ' lap' : ' laps'),
      )
      for (let [title, value] of [
        results.solo
          ? ['Medal', medal(best) === 'Finish' ? 'Outside target' : medal(best)]
          : ['Position', 'P' + p.rank + ' / 12'],
        ['Race time', format(p.finish)],
        ['Fastest lap', format(best)],
        ['Top speed', Math.round(p.peakSpeed * 3.6) + ' km/h'],
        ...(!results.solo
          ? [
              [
                'Pit stops',
                p.stops +
                  (p.stops ? '  ·  ' + p.pitTime.toFixed(2) + ' s' : ''),
              ],
              ...(p.penalty ? [['Missed stop', '+25 s']] : []),
            ]
          : []),
        ['Personal best', format(prior ? Math.min(prior, best) : best)],
      ]) {
        let r = document.createElement('div')
        r.className = 'row'
        r.innerHTML = '<b>' + title + '</b><span>' + value + '</span>'
        cont.append(r)
      }
      if (!prior || best < prior) para('New personal best at Circuit d’Azur')
      if (season) {
        para(
          'Round ' +
            season.round +
            ' of 6   ·   ' +
            (savedOutcome
              ? 'Standings saved'
              : 'Unable to save. Check local storage.'),
        )
        action('Championship standings', openSeason, true)
      } else
        action(
          results.solo ? 'Run again' : 'Race again',
          () => start(false, sessionMode, lastGrid),
          true,
        )
      if (api.hasHighlights()) action('Race highlights', () => replay(true))
      if (!results.solo)
        action('Race classification', () => open('classification'))
      action('Lap analysis', () => open('laps'))
      cornerButton()
      if (api.canReplay()) action('Trackside replay', replay)
      action('Return to menu', home)
    }
  }
  overlay.onclick = (e) => {
    if (e.target === overlay) close()
  }
  function keydown(e) {
    if (api.inLocal()) return
    let k = e.code
    if (api.weekend.active()) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      e.preventDefault()
      if (!e.repeat || k === 'KeyA' || k === 'KeyD') api.weekend.key(k)
      return
    }
    if (story.visible()) return story.keydown(e)
    if (
      !active &&
      !modal &&
      !orbit.active &&
      (k === 'KeyJ' || k === 'KeyL') &&
      !e.metaKey &&
      !e.ctrlKey
    ) {
      if (!e.repeat) {
        if (k === 'KeyL') api.openLocal()
        else story.resume()
      }
      return
    }
    if (api.inScene()) {
      if (
        [
          'Space',
          'Enter',
          'Escape',
          'KeyW',
          'ArrowUp',
          'KeyP',
          'KeyB',
          'KeyH',
          'KeyC',
        ].includes(k) &&
        !e.repeat
      ) {
        if (k !== 'KeyW' && k !== 'ArrowUp') e.preventDefault()
        api.skipScene()
        if (
          !['KeyW', 'ArrowUp', 'KeyP', 'KeyB', 'KeyH', 'KeyC'].includes(k) ||
          modal
        )
          return
      } else return
    }
    if (replaying) {
      if (!e.repeat && k === 'KeyC') $('#replayCamera').click()
      if (!$('#chapters').hidden && (k === 'ArrowLeft' || k === 'ArrowRight')) {
        e.preventDefault()
        if (!e.repeat)
          $(k === 'ArrowLeft' ? '#prevChapter' : '#nextChapter').click()
      }
      if (!e.repeat && k === 'KeyP') $('#freeze').click()
      if (k === 'KeyH' && !e.repeat) $('#replay').classList.toggle('clean')
      if (k === 'Escape' || k === 'Enter' || k === 'Space') {
        e.preventDefault()
        stopReplay()
      }
      return
    }
    if (e.altKey || e.metaKey || e.ctrlKey) return
    if (
      !active &&
      !modal &&
      (k === 'KeyV' || (k === 'Escape' && orbit.active))
    ) {
      if (!e.repeat) inspect(!orbit.active)
      return
    }
    if (orbit.active && !modal) {
      if (k === 'KeyX' || k === 'KeyS') {
        if (!e.repeat) {
          if (k === 'KeyX') lighting(!orbit.studio)
          else orbit.save = true
        }
        return
      }
      if (e.target === zoom && k.startsWith('Arrow')) return
    }
    if (k === 'Escape' || k === 'KeyP') {
      if (!e.repeat) {
        if (modal) close()
        else pause()
      }
      return
    }
    if (
      !e.repeat &&
      k === 'KeyK' &&
      !orbit.active &&
      (!modal || modal === 'pause' || modal === 'settings' || modal === 'wheel')
    ) {
      if (modal === 'wheel') close()
      else openWheel()
      return
    }
    if (modal) return
    if (
      active &&
      (k === 'BracketLeft' || k === 'BracketRight') &&
      options.camera === 1
    ) {
      options.seat = Math.max(
        -4,
        Math.min(4, options.seat + (k === 'BracketRight' ? 1 : -1)),
      )
      save()
      api.seat()
      return
    }
    if (
      !active &&
      !orbit.active &&
      !e.repeat &&
      (k === 'Digit3' || k === 'Digit5')
    ) {
      quickRace(Number(k.slice(-1)))
      return
    }
    if (!active && k === 'Enter' && document.activeElement === document.body) {
      start()
      return
    }
    if (
      active &&
      [
        'ArrowUp',
        'ArrowRight',
        'ArrowLeft',
        'ArrowDown',
        'Space',
        'KeyW',
        'KeyS',
        'KeyA',
        'KeyD',
        'KeyX',
        'ShiftLeft',
        'ShiftRight',
      ].includes(k)
    ) {
      e.preventDefault()
      // Only physical keyboard arrows use pedal travel. Touch buttons keep
      // their direct response even though their data-code uses arrow names.
      if (!e.repeat && !pedals.key(k, true)) keys.add(k)
    }
    if (e.repeat) return
    if (active && dash.key(k)) return
    if (k === 'KeyF') full()
    if (k === 'KeyB') {
      if (active) api.session().box()
      else if (!orbit.active) start(true)
    }
    if (k === 'KeyT' && active) api.session().box(2)
    if (k === 'KeyM') toggle()
    if (active && k === 'KeyH') $('#hud').classList.toggle('clean')
    if (active && k === 'KeyC') view()
    if (active && k === 'KeyR') api.recover()
    if (active && k === 'KeyG') api.shift(2)
    if (active && (k === 'KeyQ' || k === 'KeyE'))
      api.shift(k === 'KeyE' ? 1 : -1)
    if (!active && k.startsWith('Arrow'))
      resizePaint(
        (options.paint + (['ArrowLeft', 'ArrowDown'].includes(k) ? 5 : 1)) % 6,
      )
  }
  addEventListener('keydown', keydown)
  addEventListener('keyup', (e) => {
    if (!pedals.key(e.code, false)) keys.delete(e.code)
  })
  addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  for (let el of $$('#touch button')) {
    el.onpointerdown = (e) => {
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      keys.add(el.dataset.code)
      el.classList.add('pressed')
    }
    el.onlostpointercapture = () => {
      keys.delete(el.dataset.code)
      el.classList.remove('pressed')
    }
    el.oncontextmenu = (e) => e.preventDefault()
  }
  $('#shiftUp').onpointerdown = () => api.shift(1)
  $('#shiftDown').onpointerdown = () => api.shift(-1)
  let focusRow = 0
  function focusPad(row) {
    const rows = [...cont.children].filter((e) =>
      e.matches('button,.row:has(button),.turnNav,.levelRow'),
    )
    if (!rows.length) return
    focusRow = (row + rows.length) % rows.length
    cont
      .querySelectorAll('.padFocus')
      .forEach((el) => el.classList.remove('padFocus'))
    const selected = rows[focusRow]
    selected.classList.add('padFocus')
    selected.scrollIntoView({ block: 'nearest' })
    return selected
  }
  const pad = controller(options, (action, data) => {
    if (action === 'disconnect') {
      pause()
      return
    }
    if (api.weekend.active()) return api.weekend.pad(data)
    if (story.visible()) return story.pad(data)
    const { held, edge, move, x, y, zoom: z, dt } = data
    if (api.inScene()) {
      if (edge(0) || edge(1) || edge(9) || held(7)) api.skipScene()
      return
    }
    if (replaying) {
      if (edge(1) || edge(9)) stopReplay()
      else if (!$('#chapters').hidden && (edge(12) || edge(13)))
        $(edge(12) ? '#prevChapter' : '#nextChapter').click()
      else if (edge(2)) $('#replayCamera').click()
      else if (edge(0)) $('#freeze').click()
      else if (edge(3) && !$('#jump').hidden) $('#jump').click()
      else if (edge(5) || edge(4)) $('#replayRate').click()
      else if (edge(8)) $('#replay').classList.toggle('clean')
      else if (Math.abs(move) === 1) {
        const seek = $('#seek')
        seek.value = +seek.value + move * 34
        seek.dispatchEvent(new Event('input'))
      }
      return
    }
    if (modal) {
      if (edge(1) || edge(9)) {
        close()
        return
      }
      if (move || edge(0)) {
        const row = focusPad(
          focusRow + (Math.abs(move) === 2 ? Math.sign(move) : 0),
        )
        if (!row) return
        if (row.matches('.levelRow')) {
          const range = row.querySelector('input')
          if (Math.abs(move) === 1) {
            range.value = Number(range.value) + 5 * move
            range.oninput()
          } else if (edge(0)) range.ondblclick()
        } else if (row.matches('.turnNav')) {
          if (Math.abs(move) === 1) row.children[move < 0 ? 0 : 1].click()
        } else if (row.matches('button')) {
          if (edge(0)) row.click()
        } else if (Math.abs(move) === 1 || edge(0)) {
          const all = [...row.querySelectorAll('button')]
          const old = all.findIndex((b) => b.classList.contains('selected')),
            n = focusRow
          all[(old + (move || 1) + all.length) % all.length].click()
          focusPad(n)
        }
      }
      return
    }
    if (active) {
      if (edge(9)) {
        pause()
        return
      }
      if (dash.pad(edge)) return
      if (edge(2)) view()
      if (edge(12)) api.session().box()
      if (edge(15)) api.session().box(2)
      if (edge(11)) api.recover()
      if (edge(8)) $('#hud').classList.toggle('clean')
      if (edge(4)) api.shift(-1)
      if (edge(5)) api.shift(1)
      if (edge(10)) api.shift(2)
      return
    }
    if (orbit.active) {
      if (edge(2)) lighting(!orbit.studio)
      if (edge(0)) orbit.save = true
      if (edge(1) || edge(3)) {
        inspect(false)
        return
      }
      orbit.theta += dt * x * 2.71
      orbit.phi = Math.min(1.43, Math.max(0.002, orbit.phi + y * dt * 1.31))
      if (Math.abs(z) < 0.04) orbit.triggerReady = true
      else if (orbit.triggerReady) {
        zoom.value = orbit.zoom + z * dt * 1.4
        orbit.zoom = +zoom.value
      }
    } else {
      if (edge(11)) return api.openLocal()
      if (edge(10)) {
        story.resume()
        return
      }
      if (edge(13)) {
        openSeason()
        focusPad(0)
        return
      }
      if (edge(12)) {
        start(true)
        return
      }
      if (edge(0) || edge(9)) {
        start()
        return
      }
      if (edge(2)) {
        open('setup')
        focusPad(0)
        return
      }
      if (edge(3)) {
        inspect(true)
        return
      }
      if (edge(8)) {
        open('settings')
        focusPad(0)
        return
      }
    }
    let delta = edge(4)
      ? -1
      : edge(5)
        ? 1
        : orbit.active
          ? edge(14)
            ? -1
            : edge(15)
              ? 1
              : 0
          : Math.abs(move) === 1
            ? move
            : 0
    if (delta) resizePaint((options.paint + delta + 6) % 6)
  })
  function read() {
    const held = (...a) => a.some((k) => keys.has(k))
    const stick = pad.state
    const cam = wheel.read()
    const digital = +held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA')
    const physical = Math.abs(stick.steer) > 0.001
    const keyboard = pedals.read()
    const brake = Math.max(keyboard.brake, +held('ArrowDown'), stick.brake)
    const gas = keyboard.braking
      ? 0
      : Math.max(
          +held('ArrowUp'),
          stick.throttle,
          brake ? 0 : keyboard.throttle,
        )
    const levers = gas || brake || keyboard.braking
    return {
      ...dash.inputs(),
      throttle: levers ? gas : cam?.throttle || 0,
      brake: levers
        ? brake
        : cam?.brake && api.current()?.v > 0.3
          ? cam.brake
          : 0,
      wheelAngle: cam && !digital && !physical ? -cam.angle : undefined,
      analog: !digital && (physical || !!cam),
      steer: digital || stick.steer || cam?.steer || 0,
      boost: held('Space') || stick.boost,
      drift: held('ShiftLeft', 'ShiftRight') || stick.drift || !!cam?.drift,
      back: held('KeyX') || (!dash.active() && stick.back),
    }
  }
  if (options.paint) resizePaint(options.paint)
  else $('#paintLabel').textContent = names[0]
  home()
  try {
    if (sessionStorage.getItem('apex-reopen-setup')) {
      sessionStorage.removeItem('apex-reopen-setup')
      open('setup')
    }
  } catch {}
  try {
    if (sessionStorage.getItem('apex-start-round')) {
      sessionStorage.removeItem('apex-start-round')
      setTimeout(() => {
        if (!active && !modal) runRound()
      }, 0)
    }
  } catch {}
  if (globalThis.APEX_STORY) story.resume()
  return {
    home,
    storyVisible: story.visible,
    storyCheckpoint(r) {
      if (!chapter) return
      if (r.qualifying) {
        grid ??= qualifyHere(r.player.finish)
        chapter = story.qualified(grid)
      } else story.finish(r)
    },
    orbit,
    wheelEnabled: wheel.active,
    instruments: dash.update,
    releaseCamera() {
      clearInput()
      wheel.stop()
    },
    pole(r) {
      grid ??= qualifyHere(r.player.finish)
      return grid[0].id === 7 && !!r.player.finish
    },
    pad,
    read,
    stopReplay,
    finish(r) {
      wheel.stop()
      if (season) {
        if (r.qualifying) {
          grid ??= qualifyHere(r.player.finish)
          savedOutcome = saveGrid(grid)
        } else savedOutcome = saveRound(r)
      }
      if (!r.qualifying) grid = null
      results = r
      $('#hud').hidden = true
      if (
        season &&
        !r.qualifying &&
        options.scenes &&
        r.player.finish &&
        !r.player.retired
      ) {
        const podium = (r.finishTable?.() ?? r.order).slice(0, 3)
        if (
          podium.length === 3 &&
          podium.every((c) => c.finish && !c.retired) &&
          podium.some((c) => c.id === r.player.id)
        ) {
          api.weekend.ceremony(r, () => open('end'))
          return
        }
      }
      open('end')
    },
  }
}
