import { icon } from './ui.js'
import { names, short } from './livery.js'
import { length, point, clamp } from './base.js'
import { circuitNames, layout, edge } from './course-data.js'
import { envelope } from './driver.js'
import { navigation } from './race.js'
import { revs } from './engine.js'
import { namesOfTyres, lastCall, pitCall } from './pit.js'
import { failures, corners } from './damage.js'
import { format } from './hud.js'

const colors = ['#ff3047', '#56d6ff']
const compound = ['#ff5465', '#ffda51', '#f6f7ff']
const two = (n) => String(n).padStart(2, '0')
const out = (p) => !!(p.finish || p.retired || p.timedOut)
const time = (t) => (t ? format(t) : '–:––.–––')
const team = (p) => names[p.team] + ' #' + p.num
const players = (r) => r.players || [r.player, r.player2]
const seatTag = (i) => '<b class="lh-seat lh-s' + i + '">P' + (i + 1) + '</b>'
const escape = (str) =>
  String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
const shortcutLabels = [
  'Accelerate / brake',
  'Steer',
  'Overtake / drift',
  'Shift down / up',
  'Toggle gearbox',
  'Camera / look back',
  'Pit / change tyre',
  'Recover',
]
function shortcuts(device) {
  if (device.includes('WASD'))
    return [
      'W / S',
      'A / D',
      'Space / L Shift',
      'Q / E',
      'G',
      'C / X',
      'B / T',
      'R',
    ]
  if (device.includes('Arrows'))
    return [
      '↑ / ↓',
      '← / →',
      'Enter / R Shift',
      'J / U',
      'M',
      'O / L',
      'K / I',
      'P',
    ]
  return device.startsWith('PS')
    ? [
        'R2 / L2',
        'Left stick',
        '✕ / ○',
        'L1 / R1',
        'L3',
        '□ / △',
        'D-pad ↑ / →',
        'R3',
      ]
    : [
        'RT / LT',
        'Left stick',
        'A / B',
        'LB / RB',
        'LS press',
        'X / Y',
        'D-pad ↑ / →',
        'RS press',
      ]
}
function hidden(node, value) {
  if (node.hidden !== value) node.hidden = value
}
function text(node, value) {
  const s = String(value)
  if (node.textContent !== s) node.textContent = s
}
function label(node, value, type = '') {
  if (node.hidden !== !value) node.hidden = !value
  if (value) {
    text(node, value)
    if (node.dataset.tone !== type) node.dataset.tone = type
  }
}

// One cached course silhouette. Each view draws the owner's marker last,
// keeping its colour legible when both cars are crossing the same apex.
function trackMap() {
  const route = []
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (let i = 0; i < 512; i++) {
    const { x, z } = point((length * i) / 512)
    route.push([x, z])
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, z)
    bottom = Math.max(bottom, z)
  }
  const sx = (left + right) * 0.5,
    sz = (top + bottom) * 0.5
  const k = 248 / Math.max(right - left, bottom - top)
  const path = new Path2D()
  for (const [x, z] of route)
    path.lineTo(144 + k * (x - sx), 144 + k * (z - sz))
  path.closePath()
  const bg = document.createElement('canvas')
  bg.width = bg.height = 288
  const ctx = bg.getContext('2d')
  ctx.lineJoin = 'round'
  for (const [w, c] of [
    [18, '#080f1dde'],
    [7, '#f5f7ff'],
  ]) {
    ctx.lineWidth = w
    ctx.strokeStyle = c
    ctx.stroke(path)
  }
  const start = point(0)
  ctx.fillStyle = 'white'
  ctx.fillRect(133 + k * (start.x - sx), 141 + k * (start.z - sz), 22, 6)
  return (c, r, seat) => {
    c.clearRect(0, 0, 288, 288)
    c.drawImage(bg, 0, 0)
    function dot(s, color, radius, active = false) {
      const { x, z } = point(s)
      c.beginPath()
      c.arc(144 + k * (x - sx), 144 + k * (z - sz), radius, 0, Math.PI * 2)
      c.fillStyle = color
      c.fill()
      c.strokeStyle = active ? 'white' : '#0a101d'
      c.lineWidth = active ? 5 : 3
      c.stroke()
    }
    const both = players(r)
    for (const car of r.cars)
      if (!out(car) && !both.includes(car)) dot(car.s, '#afb7cb', 6)
    if (r.sc && r.sc < 3) dot(r.scS, '#ffcc23', 9)
    if (!out(both[1 - seat])) dot(both[1 - seat].s, colors[1 - seat], 11)
    dot(both[seat].s, colors[seat], 13, true)
  }
}

function panel(i, handlers) {
  const root = document.createElement('section')
  root.className = 'lh-view lh-s' + i
  root.dataset.seat = i
  root.setAttribute('aria-label', 'Player ' + (i + 1))
  root.innerHTML = `
    <div class="lh-top">
      <div class="lh-score">
        <div class="lh-board">
          ${seatTag(i)}
          <div><small>Pos</small><strong data-field="rank"></strong><span data-field="field"></span></div>
          <div><small>Lap</small><strong data-field="lap"></strong><span data-field="laps"></span></div>
        </div>
        <div class="lh-gap"><b data-field="car"></b><span data-field="gap"></span></div>
      </div>
      <div class="lh-tools">
        <div class="lh-clock">
          <div><small>Lap time</small><b data-field="time"></b></div>
          <div><small>Best</small><b data-field="best"></b></div>
        </div>
        <button data-field="view" title="Player ${i + 1} camera" aria-label="Change Player ${i + 1} camera">${icon('cam')}</button>
        <button data-field="pause" title="Pause race (Esc)" aria-label="Pause race">${icon('pause')}</button>
      </div>
    </div>
    <div class="lh-coach" data-field="coach" hidden>
      <svg viewBox="0 0 28 32" aria-hidden="true"><path d="M5 29V10Q5 8 7 8H24M18 2l6 6-6 6"/></svg>
      <div><small data-field="corner"></small><b data-field="guide"></b></div>
    </div>
    <div class="lh-start" data-field="start" hidden>
      <div>${'<i></i>'.repeat(5)}</div><b data-field="hint"></b>
    </div>
    <canvas class="lh-map" data-field="map" width="288" height="288" aria-hidden="true"></canvas>
    <div class="lh-dash" data-field="dash">
      <div class="lh-rpm"><i data-field="rev"></i></div>
      <div class="lh-read">
        <b data-field="gear"></b>
        <strong data-field="speed"></strong>
        <span><em data-field="mode"></em>km/h</span>
        <div class="lh-tyre"><i data-field="tyre"></i><b data-field="wear"></b></div>
      </div>
      <div class="lh-power">${icon('bolt')}<div><i data-field="charge"></i></div><b data-field="energy"></b>
      <div class="lh-pedals"><i data-field="gas"></i><i data-field="brake"></i></div></div>
    </div>
    <div class="lh-info" role="status">
      <b data-field="flag" hidden></b><b data-field="alert" hidden></b>
    </div>
    <div class="lh-done" data-field="done" hidden>
      ${icon('flag')}
      <div><strong data-field="result"></strong><span data-field="detail"></span></div>
    </div>`
  const f = Object.fromEntries(
    [...root.querySelectorAll('[data-field]')].map((el) => [
      el.dataset.field,
      el,
    ]),
  )
  f.view.onclick = () => handlers.camera(i)
  f.pause.onclick = () => handlers.pause()
  f.context = f.map.getContext('2d')
  f.lamps = [...f.start.querySelectorAll('i')]
  return { root, ...f }
}

function damage(p) {
  if (p.punctures)
    return (
      corners.filter((_, j) => p.punctures & (1 << j)).join(' ') + ' puncture'
    )
  if (p.heat > 108) return 'Coolant ' + Math.round(p.heat) + '°C'
  if (p.broken & 3) return 'Front wing lost'
  if (p.broken & 4) return 'Rear wing lost'
  if (Math.abs(p.alignment) > 0.17) return 'Suspension damage'
  if (p.gearbox > 0.19) return 'Gearbox damage'
  if (p.cooling > 0.25) return 'Cooling leak'
  if (p.front > 0.12 || p.rear > 0.12) return 'Aero damage'
  if (p.floor > 0.16) return 'Floor damage'
  return ''
}

function timing(p, other, i, r) {
  if (r.countdown > 0) return 'Player ' + (i + 1)
  if (other.retired || other.timedOut) return 'P' + (2 - i) + ' out'
  if (other.finish) return 'P' + (2 - i) + ' finished'
  const d = p.s - other.s
  const distance = Math.abs(d)
  const gap =
    distance > 999
      ? (distance / 1000).toFixed(1) + ' km'
      : Math.round(distance) + ' m'
  return Math.abs(d) < 1
    ? 'Side by side'
    : 'P' + (2 - i) + ' · ' + gap + ' ' + (d > 0 ? 'behind' : 'ahead')
}

function coach(f, p, r, setup, keys, notice) {
  const start = r.countdown > 0
  const bend = navigation(p.s)
  const lane = (p.laps + 1) * length - p.s
  const option = !p.pit && p.laps < r.laps - 1
  const entry = option && lane > 157 && lane < (p.requested ? 540 : 317)
  const box = Math.max(0, Math.ceil((lane - pitCall) / 5) * 5)
  const visible =
    !start && !p.pit && !p.reverse && (entry || bend.metres <= 270)
  hidden(f.coach, !visible)
  if (visible) {
    const auto = setup.brakeHelp && p.assistBrake > 0.078
    const brake =
      !entry &&
      (setup.brakeHelp
        ? auto
        : p.v > envelope(p.s + Math.max(12, p.v * 0.3), p.roadGrip) - 1.1)
    const tone = brake ? 'red' : entry ? 'pit' : ''
    if (f.coach.dataset.tone !== tone) f.coach.dataset.tone = tone
    f.coach.classList.toggle('lh-left', !entry && !bend.right)
    text(
      f.corner,
      entry ? (p.requested ? 'Auto pit' : 'Pit in') : 'Turn ' + two(bend.index),
    )
    text(
      f.guide,
      entry
        ? box
          ? box + ' m'
          : 'Right'
        : brake
          ? auto
            ? 'Auto brake'
            : 'Brake'
          : Math.ceil(bend.metres / 5) * 5 + ' m',
    )
  }
  const control = r.sc
    ? [
        '',
        'Safety car · Hold position',
        'Safety car in this lap',
        'No passing until the line',
      ][r.sc]
    : p.flag
      ? 'Yellow · No passing'
      : r.green > 0
        ? 'Green flag'
        : ''
  label(f.flag, start ? '' : control, r.sc || p.flag ? 'yellow' : 'green')
  const issue = damage(p)
  const note = (s, type) => label(f.alert, s, type)
  const message =
    notice && notice.until > r.elapsed - Math.max(0, r.countdown)
      ? notice.value
      : ''
  if (start) return note(message)
  if (p.pit) {
    if (p.pit === 1)
      return note(
        'Pit lane · ' + Math.max(0, Math.round(-p.pitPos)) + ' m to box',
        'pit',
      )
    if (p.pit === 3) return note('Pit exit · Auto', 'pit')
    return note(
      (p.pitWait ? 'Hold for traffic' : 'Pit stop') +
        ' · ' +
        p.pitTime.toFixed(2) +
        ' s',
      'pit',
    )
  }
  if (message) return note(message)
  if (Math.abs(p.x) > edge + 0.3)
    return note('Off track · ' + keys[7] + ' to recover', 'red')
  if (p.requested)
    return note(
      (lane < lastCall ? 'Box next lap' : 'Box this lap') +
        ' · ' +
        namesOfTyres[p.nextTyre],
      'pit',
    )
  if (p.overRev) return note('Shift blocked', 'red')
  if (p.manual && p.limiter && p.gear < 8) return note('Shift up', 'red')
  if (p.reverse) return note('Reverse')
  if (issue)
    return note(
      issue + (option ? ' · ' + keys[6].split(' / ')[0] + ' to box' : ''),
      'red',
    )
  if (
    option &&
    lane > lastCall &&
    (entry ||
      (setup.strategy && !p.stops && r.laps - p.laps === 2 && lane < 820))
  )
    return note(
      (setup.strategy && !p.stops ? 'Pit required' : 'Pit entry') +
        ' · ' +
        keys[6].split(' / ')[0] +
        ' to box',
      'pit',
    )
  if (p.firing && !p.managed) return note('Overtake', 'green')
  if (p.lock > 0.38) return note('Lock-up', 'red')
  if (r.elapsed < 0.68) return note('Go!', 'green')
  note('')
}

function view(f, r, i, setup, device, notice, draw) {
  const both = players(r),
    p = both[i],
    other = both[1 - i]
  const start = r.countdown > 0,
    done = out(p)
  text(f.rank, p.rank)
  text(f.field, ' / ' + r.cars.length)
  text(f.lap, Math.min(p.laps + 1, r.laps))
  text(f.laps, ' / ' + r.laps)
  text(
    f.time,
    format(
      Math.max(0, done ? p.laptimes?.at(-1) || 0 : r.elapsed - p.lapStart),
    ),
  )
  text(f.best, time(p.best))
  text(f.car, short[p.team] + ' ' + p.num)
  text(f.gap, done ? (p.finish ? 'Finished' : 'Out') : timing(p, other, i, r))
  hidden(f.done, !done)
  hidden(f.dash, done)
  hidden(f.map, done)
  hidden(f.start, !start || done)
  if (done) {
    hidden(f.coach, true)
    hidden(f.flag, true)
    hidden(f.alert, true)
    text(f.result, p.finish ? 'Finished · P' + p.rank : 'Retired')
    const status = p.finish
      ? time(p.finish) + (p.penalty ? ' (+' + p.penalty + ' s)' : '')
      : failures[p.retired] || 'Did not finish'
    text(
      f.detail,
      status + (out(other) ? '' : ' · P' + (2 - i) + ' still racing'),
    )
    return
  }
  if (start) {
    const lights = Math.floor((4.25 - r.countdown) / 0.635)
    f.lamps.forEach((el, n) => el.classList.toggle('lit', n < lights))
    text(
      f.hint,
      setup.auto
        ? 'Auto-throttle on'
        : 'Hold ' + device.keys[0].split(' / ')[0] + ' to launch',
    )
  }
  if (draw) draw(f.context, r, i)
  text(f.gear, p.reverse ? 'R' : p.gear)
  text(f.speed, String(Math.round(Math.abs(p.v) * 3.6)).padStart(3, '0'))
  text(f.mode, p.manual ? 'MAN' : 'AUTO')
  text(f.tyre, namesOfTyres[p.compound][0])
  f.tyre.style.color = compound[p.compound]
  text(f.wear, Math.round(clamp(1 - p.wear, 0, 1) * 100) + '%')
  text(f.energy, Math.round(p.boost) + '%')
  f.gas.style.transform = 'scaleX(' + p.throttle + ')'
  f.brake.style.transform = 'scaleX(' + p.pressure + ')'
  f.charge.style.transform = 'scaleX(' + p.boost / 100 + ')'
  f.rev.style.width = (Math.ceil(revs(p, start) * 15) / 15) * 100 + '%'
  coach(f, p, r, setup, device.keys, notice)
}
function controls(devices, missing) {
  const key = (i, row) =>
    '<b>' + (missing.includes(i) ? '–' : escape(devices[i].keys[row])) + '</b>'
  const title = (i) =>
    '<div class="lh-pad lh-s' +
    i +
    '">' +
    seatTag(i) +
    '<span>' +
    escape(missing.includes(i) ? 'Disconnected' : devices[i].name) +
    '</span></div>'
  return `<div class="lh-inputs">
    <div>${title(0)}<small>Controls</small>${title(1)}</div>
    ${shortcutLabels.map((label, j) => '<div>' + key(0, j) + '<span>' + label + '</span>' + key(1, j) + '</div>').join('')}
  </div>`
}

function classification(r) {
  const table = r.finishTable()
  const humans = players(r).map(
    (p) => table.find((row) => row.id === p.id) || p,
  )
  const seat = (p) => humans.findIndex((h) => h.id === p.id)
  const first = table.find((p) => p.finish)
  const fastest = table.reduce(
    (best, p) => (p.best && (!best || p.best < best.best) ? p : best),
    null,
  )
  const title = first
    ? (seat(first) < 0 ? team(first) : 'Player ' + (seat(first) + 1)) + ' wins'
    : 'Race over'
  const cards = humans
    .map((p, i) => {
      const failure = failures[p.retired] || 'Did not finish'
      return `<div class="lh-result lh-s${i}">
      <div>${seatTag(i)}<strong>${escape(team(p))}</strong>${first === p ? icon('cup') : ''}</div>
      <div>
        <strong>${p.finish ? 'P' + p.rank : 'DNF'}</strong>
        <div><small>${p.finish ? 'Race time' : 'Status'}</small><b>${p.finish ? time(p.finish) : failure}</b></div>
        <div class="${fastest === p ? 'lh-fast' : ''}"><small>Best lap</small><b>${time(p.best)}</b></div>
      </div>
      ${p.penalty ? '<span>Includes +' + p.penalty + ' s · Missed stop</span>' : ''}
    </div>`
    })
    .join('')
  const grid =
    table.length <= 2
      ? ''
      : `<div class="lh-places" aria-label="Final standings">${table
          .map((p, j) => {
            const i = seat(p)
            const stamp = !p.finish
              ? p.retired || p.timedOut
                ? 'DNF'
                : 'Lap ' + (p.laps + 1)
              : p.laps < first.laps
                ? '+' +
                  (first.laps - p.laps) +
                  ' lap' +
                  (first.laps - p.laps === 1 ? '' : 's')
                : p === first
                  ? time(p.finish)
                  : '+' + (p.finish - first.finish).toFixed(3)
            return `<div class="${i < 0 ? '' : 'lh-s' + i}"><b>${two(j + 1)}</b><i style="background:${p.color}"></i><strong>${escape(i < 0 ? p.name : 'P' + (i + 1) + ' · ' + short[p.team] + ' ' + p.num)}</strong><em>${p.penalty ? '+' + p.penalty + ' s' : ''}</em><span>${stamp}</span></div>`
          })
          .join('')}</div>`
  return {
    title,
    body:
      '<div class="lh-results">' +
      cards +
      '</div>' +
      grid +
      (!fastest
        ? ''
        : `<div class="lh-record"><strong>Fastest lap</strong>${escape(seat(fastest) >= 0 ? 'Player ' + (seat(fastest) + 1) : fastest.name)}<b>${time(fastest.best)}</b></div>`),
  }
}

// Local input owns keyboard and pad event polling. Dispatching the same
// button clicks for controller, keyboard and mouse keeps pause and race
// exit behaviour identical, including the early finish confirmation.
export function localHud(handlers) {
  const root = document.createElement('div')
  root.id = 'localHud'
  root.hidden = true
  const views = [0, 1].map((i) => panel(i, handlers))
  const overlay = document.createElement('div')
  overlay.id = 'localOverlay'
  overlay.hidden = true
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-labelledby', 'lhHeading')
  root.append(...views.map((v) => v.root), overlay)
  document.body.append(root)
  let setup = {},
    settings = [],
    plans = [],
    race = null,
    draw,
    refresh = 0,
    missing = [],
    devices = [],
    notices = [],
    focus = '',
    result = null
  const actions = () => [...overlay.querySelectorAll('button:enabled')]
  function select(button, move = true) {
    if (!button) return
    focus = button.dataset.action
    for (const el of actions())
      el.classList.toggle('lh-selected', el === button)
    if (move) {
      button.focus({ preventScroll: true })
      button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }
  overlay.addEventListener('focusin', (event) => {
    if (event.target.matches('button:enabled')) select(event.target, false)
  })
  function close() {
    overlay.hidden = true
    overlay.dataset.screen = ''
    root.classList.remove('lh-modal')
    for (const view of views) view.root.inert = false
    focus = ''
  }
  function dialog(screen, keepFocus = false) {
    const end = screen === 'end',
      finish = screen === 'finish'
    const canEnd = !finish && race && players(race).filter(out).length === 1
    const disconnected = missing.length > 0
    const title = end ? 'End this race?' : finish ? result.title : 'Race paused'
    const laps = race?.laps || setup.laps
    const course = circuitNames[layout]
    const description =
      course +
      '  /  ' +
      laps +
      ' lap' +
      (laps === 1 ? '' : 's') +
      '  /  ' +
      (setup.duel ? 'Duel' : 'Full grid')
    const problem = disconnected
      ? `<div class="lh-missing" role="alert"><strong>${missing.map((i) => 'P' + (i + 1)).join(' & ')} disconnected</strong><span>Press A / ✕ on a free pad, W for WASD or ↑ for arrows.</span></div>`
      : ''
    const pending = canEnd ? players(race).findIndex((p) => !out(p)) : -1
    const content = finish
      ? result.body
      : end
        ? `<p>Player ${pending + 1} is still racing and will be marked as DNF.</p>`
        : controls(devices, missing)
    overlay.innerHTML = `<div class="lh-sheet">
      <div class="lh-heading">
        <div><small>Split screen</small><strong id="lhHeading">${escape(title)}</strong></div>
        <span>${escape(description)}</span>
      </div>
      ${end ? '' : problem}
      <div class="lh-content">${content}</div>
      <div class="lh-actions"></div>
    </div>`
    overlay.hidden = false
    overlay.dataset.screen = screen
    root.classList.add('lh-modal')
    for (const view of views) view.root.inert = true
    function button(command, label, disabled = false) {
      const el = document.createElement('button')
      el.dataset.action = command
      el.disabled = disabled
      el.textContent = label
      el.onclick = () => {
        if (command === 'cancel') dialog('pause')
        else if (command === 'endRace' && !end) dialog('end')
        else handlers[command]()
      }
      overlay.querySelector('.lh-actions').append(el)
    }
    if (end) {
      button('cancel', 'Back')
      button('endRace', 'End race')
    } else {
      if (!finish) button('resume', 'Resume', disconnected)
      button('restart', finish ? 'Race again' : 'Restart', disconnected)
      if (canEnd) button('endRace', 'End race')
      button('lobby', 'Race setup')
      button('exit', 'Garage')
    }
    const choices = actions()
    select(
      (keepFocus && choices.find((b) => b.dataset.action === focus)) ||
        choices[0],
    )
  }
  function connections(lost = [], names) {
    const changed =
      missing.join() !== lost.join() ||
      (!!names && names.some((d, i) => d !== devices[i]?.name))
    if (!changed) return
    const rejoined = missing.length && !lost.length
    missing = lost.slice()
    if (names) devices = names.map((name) => ({ name, keys: shortcuts(name) }))
    const screen = overlay.dataset.screen
    if (!overlay.hidden && screen !== 'end') dialog(screen, !rejoined)
  }
  function show(options) {
    setup = options
    settings = [
      options,
      {
        ...options,
        brakeHelp: options.brakeHelp2 ?? options.brakeHelp,
        auto: options.auto2 ?? options.auto,
      },
    ]
    race = result = null
    notices = []
    plans = [{}, {}]
    devices = []
    refresh = 0
    close()
    connections([], setup.devices || ['Keyboard · WASD', 'Keyboard · Arrows'])
    draw ??= trackMap()
    root.hidden = false
  }
  function note(seat, value, seconds = 1.65) {
    notices[seat] = {
      value,
      until: (race?.elapsed || 0) - Math.max(0, race?.countdown || 0) + seconds,
    }
  }
  function update(r) {
    race = r
    if (root.hidden || !overlay.hidden) return
    const now = performance.now()
    const paint = now >= refresh
    if (paint) refresh = now + 65
    for (const i of [0, 1]) {
      const p = players(r)[i],
        last = plans[i]
      // A tyre selection made before calling the crew would otherwise
      // have no feedback until the next pit-entry prompt.
      if (!p.pit && r.countdown <= 0 && !out(p)) {
        if (last.called && !p.requested) note(i, 'Pit call cancelled')
        else if (last.tyre != null && last.tyre !== p.nextTyre && !p.requested)
          note(i, 'Next tyre · ' + namesOfTyres[p.nextTyre])
      }
      last.called = !!p.requested && !p.pit
      last.tyre = p.nextTyre
      view(
        views[i],
        r,
        i,
        settings[i],
        devices[i],
        notices[i],
        paint ? draw : null,
      )
    }
  }
  function action(command) {
    if (root.hidden || overlay.hidden) return false
    const buttons = actions()
    const current = Math.max(
      0,
      buttons.findIndex((b) => b.dataset.action === focus),
    )
    if (command === 'back') {
      if (overlay.dataset.screen === 'end') dialog('pause')
      else if (overlay.dataset.screen === 'finish') handlers.lobby()
      else if (!missing.length) handlers.resume()
    } else if (command === 'confirm') buttons[current]?.click()
    else if (['up', 'left', 'down', 'right'].includes(command)) {
      const step = command === 'up' || command === 'left' ? -1 : 1
      select(buttons[(current + step + buttons.length) % buttons.length])
    } else return false
    return true
  }
  return {
    show,
    update,
    connections,
    action,
    notice: note,
    pause(lost = []) {
      missing = lost.slice()
      dialog('pause')
    },
    resume: close,
    finish(r) {
      race = r
      result = classification(r)
      dialog('finish')
    },
    hide() {
      close()
      root.hidden = true
      overlay.replaceChildren()
      race = result = null
    },
  }
}
