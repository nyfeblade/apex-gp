import { localInputs } from './local-input.js'
import { colors, names, short } from './livery.js'
import { circuitNames, layout, length } from './course-data.js'
import { icon } from './ui.js'
import { point } from './base.js'

const padIcon =
  '<svg aria-hidden="true" viewBox="0 0 28 22"><path d="M5 4Q7 2 11 4h6q4-2 6 0c3 3 5 13 3 15s-5-1-7-4H9c-2 3-5 6-7 4S2 7 5 4Z"/><path d="M6 10h5m-2.5-2.5v5M18 11h.1M21 8h.1"/></svg>'
const chevron = (dir) =>
  '<svg aria-hidden="true" viewBox="0 0 20 20"><path d="' +
  (dir < 0 ? 'M12.5 4 6.5 10l6 6' : 'M7.5 4l6 6-6 6') +
  '"/></svg>'

// A compact side elevation keeps both cars visible simultaneously without
// allocating two more WebGL contexts or displacing the garage preview.
function profile(seat) {
  const uid = 'lp' + seat
  const fill = (name) => 'url(#' + uid + name + ')'
  const wheel = (x) => `<g transform="translate(${x} 95)">
 <circle r="39" fill="${fill('Rubber')}" stroke="#0a0d11" stroke-width="2"/>
 <circle r="35" stroke="#f1c84c" stroke-width="2.6" stroke-dasharray="29 10 3 6 31 12 6 13" transform="rotate(-20)"/>
 <circle r="30" fill="#0b0d10" stroke="#444652" stroke-width="1"/>
 <circle r="24.5" fill="#14171c" stroke="#333843" stroke-width="2"/>
 ${Array.from({ length: 10 }, (_, i) => `<path d="M-5 -19L0 -22 3 -9 -1 -6Z" transform="rotate(${i * 36})" fill="#06080c" stroke="#565e65" stroke-width=".6"/>`).join('')}
 <circle r="10" fill="#0e141b" stroke="var(--team)" stroke-width="1.6"/>
 <circle r="5" fill="#a7a9a5" stroke="#414758" stroke-width="3"/>
 </g>`
  return `<svg class="lp-car" aria-hidden="true" viewBox="0 0 620 146">
 <defs>
 <linearGradient id="${uid}Paint" x1="0%" x2="0%" y1="0%" y2="100%">
 <stop offset="0" stop-color="#fff" stop-opacity=".8"/>
 <stop offset=".12" stop-color="#fff" stop-opacity=".16"/>
 <stop offset=".4" stop-color="#06101f" stop-opacity="0"/>
 <stop offset=".7" stop-color="#030516" stop-opacity=".37"/>
 <stop offset="1" stop-color="#020514" stop-opacity=".95"/>
 </linearGradient>
 <linearGradient id="${uid}Carbon" x2="0%" y2="100%">
 <stop stop-color="#566070"/><stop offset=".22" stop-color="#222933"/><stop offset="1" stop-color="#05060a"/>
 </linearGradient>
 <radialGradient id="${uid}Rubber"><stop offset=".68" stop-color="#07080b"/><stop offset=".92" stop-color="#1d2028"/><stop offset="1" stop-color="#08090d"/></radialGradient>
 <radialGradient id="${uid}Shadow"><stop stop-opacity=".83"/><stop offset="1" stop-opacity="0"/></radialGradient>
 </defs>
 <ellipse cx="309" cy="134" rx="309" ry="11" fill="${fill('Shadow')}"/>
 <path fill="${fill('Carbon')}" d="M8 124L51 118 68 103 111 100 178 87 221 112 452 90 550 86 559 119 477 122 465 131H187L181 127H12Z"/>
 <path fill="#0b0d12" d="M20 116 45 105 105 97 89 122 60 126 28 126ZM539 87 559 42 570 47 555 96ZM445 99 485 89 531 58 548 84 533 105Z"/>
 <path fill="var(--team)" d="M536 40H608L601 48H535ZM10 117 17 107H66L62 118Z"/>
 <path fill="${fill('Carbon')}" d="M521 42H599L596 85 580 92H545Z"/>
 <path fill="var(--team)" d="M528 47H596L595 53H533ZM541 73 593 60 591 66 544 81Z"/>
 <path fill="#0c0f16" d="M202 83 214 109 221 128H471L503 116 530 89 503 69 448 61 342 42 288 48 251 51Z"/>
 <path d="M255 58Q261 30 292 40L306 60Z" fill="#dedce3"/>
 <path d="M256 49 280 48 277 56H252Z" fill="#162032"/>
 <path d="M240 65 232 47Q258 33 299 41L320 56" fill="none" stroke="#0d131e" stroke-width="9"/>
 <path d="M235 46Q260 34 300 40" fill="none" stroke="var(--team)" stroke-width="3"/>
 <path fill="#11131b" d="M323 27V17H313L318 11H344L349 17H336V26Z"/>
 <path fill="var(--team)" d="M299 57L313 25Q318 20 347 23L427 51 510 70 454 91 380 82 299 70Z"/>
 <path fill="${fill('Paint')}" d="M299 57L313 25Q318 20 347 23L427 51 510 70 454 91 380 82 299 70Z"/>
 <path d="M316 27 325 29 321 40 311 40Z" fill="#0c121d"/>
 <path d="M349 31 441 58 475 62 425 60Z" fill="white" opacity=".83"/>
 <path d="M17 115Q37 98 111 84L231 55 280 62 420 60 490 85 486 95 430 103 345 107 235 94 166 87 82 102 25 120Z" fill="var(--team)"/>
 <path d="M17 115Q37 98 111 84L231 55 280 62 420 60 490 85 486 95 430 103 345 107 235 94 166 87 82 102 25 120Z" fill="${fill('Paint')}"/>
 <path d="M206 92 296 78 301 104 408 111 451 110 397 119H229Z" fill="#070a11"/>
 <path d="M263 66Q281 55 355 61L455 81 423 97Q333 81 287 93Z" fill="var(--team)"/>
 <path d="M263 66Q281 55 355 61L455 81 423 97Q333 81 287 93Z" fill="${fill('Paint')}"/>
 <path d="M263 66Q272 63 282 65L290 82 276 84Z" fill="#090d15"/>
 <path d="M250 113 304 100 420 109 470 100 465 107 406 119 299 105Z" fill="${fill('Carbon')}"/>
 <path d="M184 127H467L480 122 226 121Z" fill="var(--team)"/>
 <path d="M222 63 214 51 196 51" stroke="#0a101d" stroke-width="3" fill="none"/>
 <path d="M192 47H214L216 54H190Z" fill="var(--team)"/>
 <path d="M13 116 26 114 70 109 60 125H8Z" fill="${fill('Carbon')}"/>
 <path d="M31 115 60 112M23 119 56 116M27 122 53 120" stroke="#c5c9d2" stroke-width="1"/>
 <path d="M390 65 419 71 429 83 404 77Z" fill="#1b202c" opacity=".76"/>
 <path d="M394 65 405 80M400 66 411 81M406 67 417 82M412 68 423 83" stroke="var(--team)" stroke-width="2"/>
 <text x="335" y="84" fill="#fff" font-family="barlow, sans-serif" font-size="26" text-anchor="middle" data-code></text>
 ${wheel(123)}${wheel(519)}
 </svg>`
}

const captions = [
  'Steer',
  'Throttle / brake',
  'Boost',
  'Drift',
  'Look back',
  'Camera',
  'Recover',
  'Pit / tyre',
  'Shift down / up',
  'Toggle gearbox',
  'Pause',
]
const guideKeys = [
  [
    'A / D',
    'W / S',
    'Space',
    'Left Shift',
    'X',
    'C',
    'R',
    'B / T',
    'Q / E',
    'G',
    'Esc',
  ],
  [
    '← / →',
    '↑ / ↓',
    'Enter',
    'Right Shift',
    'L',
    'O',
    'P',
    'K / I',
    'J / U',
    'M',
    'Esc',
  ],
  [
    'Left stick',
    'RT / LT',
    'A',
    'B',
    'Y',
    'X',
    'Right stick click',
    'D-pad ↑ / →',
    'LB / RB',
    'Left stick click',
    'Menu',
  ],
  [
    'Left stick',
    'R2 / L2',
    '✕',
    '○',
    '△',
    '□',
    'R3',
    'D-pad ↑ / →',
    'L1 / R1',
    'L3',
    'Options',
  ],
]
const layoutOf = (d) =>
  d.type ? (d.type === 'PS5' ? 3 : 2) : d.gas === 'KeyW' ? 0 : 1
function arrow(title, id, delta) {
  return `<button type="button" data-row="${id}" data-delta="${delta}" aria-label="${title}">${chevron(delta)}</button>`
}
function seatCard(i) {
  const p = 'Player ' + (i + 1)
  return `<div class="lp-seat" style="--seat:${i ? '#56d6ff' : '#ff3047'}">
 <div class="lp-id"><b>P${i + 1}</b><strong></strong><span class="lp-mark"></span></div>
 <div class="lp-team" data-row-target="${2 * i}">
 ${arrow(p + ' previous team', 2 * i, -1)}${profile(i)}${arrow(p + ' next team', 2 * i, 1)}
 </div>
 <div class="lp-input" data-row-target="${2 * i + 1}">
 ${arrow(p + ' previous input', 2 * i + 1, -1)}
 <button class="lp-source" data-row="${2 * i + 1}" data-delta="1" aria-label="${p} input"></button>
 ${arrow(p + ' next input', 2 * i + 1, 1)}
 </div>
 <div class="lp-shortcuts"></div>
 </div>`
}
function buttons(row, labels) {
  return labels
    .map(
      (name, i) =>
        `<button data-row="${row}" data-index="${i}" aria-pressed="false">${name}</button>`,
    )
    .join('')
}

function circuit() {
  const path = Array.from({ length: 161 }, (_, i) => point((length * i) / 160))
  const bounds = (axis) => {
    const coords = path.map((p) => p[axis])
    return [Math.min(...coords), Math.max(...coords)]
  }
  const [left, right] = bounds('x'),
    [top, bottom] = bounds('z')
  const scale = 43 / Math.max(right - left, bottom - top)
  const shape = path
    .map((p) =>
      [
        (24 + scale * (p.x - (left + right) / 2)).toFixed(2),
        (24 + scale * (p.z - (bottom + top) / 2)).toFixed(2),
      ].join(','),
    )
    .join(' ')
  return `<svg aria-hidden="true" viewBox="0 0 48 48"><polyline points="${shape}"/></svg>`
}

export function localLobby(options, handlers) {
  const el = document.createElement('section')
  el.id = 'localLobby'
  el.hidden = true
  el.setAttribute('role', 'dialog')
  el.setAttribute('aria-modal', 'true')
  el.setAttribute('aria-labelledby', 'localTitle')
  el.innerHTML = `<div class="lp-frame">
 <div class="lp-head"><div><small><i></i>Local multiplayer</small><h2 id="localTitle">Split screen</h2></div>
 <div class="lp-track">${circuit()}<div><b>Circuit d’Azur</b><span>${circuitNames[layout]} · ${(length / 1000).toFixed(2)} km</span></div></div>
 <button class="lp-close" aria-label="Return to menu">${icon('x')}</button></div>
 <div class="lp-main">
 <div class="lp-grid">${seatCard(0)}${seatCard(1)}</div>
 <div class="lp-setup">
 <div data-row-target="4"><span>Laps</span>${buttons(4, ['1', '3', '5'])}</div>
 <div data-row-target="5"><span>Grid</span>${buttons(5, ['Duel', '12 cars'])}</div>
 </div>
 <p class="lp-help"></p>
 </div>
 <div class="lp-guide" hidden></div>
 <div class="lp-foot"><button class="lp-controls ghost" data-row-target="6" data-row="6"></button>
 <button class="lp-go primary" data-row-target="7" data-row="7"><span>Start race ${icon('arrows')}</span></button></div>
 </div>`
  document.body.append(el)
  const $ = (s) => el.querySelector(s)
  const cards = [...el.querySelectorAll('.lp-seat')]
  const guide = $('.lp-guide'),
    go = $('.lp-go'),
    controls = $('.lp-controls')
  const laps = [1, 3, 5]
  const quiet = [0, 0]
  let paint = [0, 1],
    field = 0,
    distance = 1,
    focus = 7,
    returnTo = null
  const io = localInputs(options, {
    ...handlers,
    changed() {
      if (io.mode() === 'lobby') render()
      else handlers.changed?.()
    },
    action(cmd, seat) {
      if (io.mode() === 'lobby') act(cmd, seat)
      else handlers.action(cmd)
    },
  })
  function render() {
    const drivers = io.assigned()
    for (const [i, card] of cards.entries()) {
      const team = paint[i],
        d = drivers[i],
        keys = guideKeys[layoutOf(d)]
      card.style.setProperty('--team', colors[team])
      card.querySelector('strong').textContent = names[team]
      card.querySelector('[data-code]').textContent = short[team]
      card.querySelector('.lp-mark').innerHTML = colors
        .map(
          (c, k) =>
            `<i style="--color:${c}" class="${team === k ? 'on' : ''}"></i>`,
        )
        .join('')
      const button = card.querySelector('.lp-source')
      button.innerHTML =
        (d.type ? padIcon : icon('keys')) + '<span>' + d.name + '</span>'
      button.setAttribute(
        'aria-label',
        'Player ' + (i + 1) + ' input, ' + d.name + '. Change input',
      )
      card.querySelector('.lp-shortcuts').innerHTML =
        `<span><b>${keys[0]}</b> Steer</span><span><b>${keys[1]}</b> Gas / brake</span>`
    }
    el.querySelectorAll('[data-index]').forEach((b) =>
      b.setAttribute(
        'aria-pressed',
        +b.dataset.index === (b.dataset.row === '4' ? distance : field),
      ),
    )
    const pads = drivers.filter((d) => d.type)
    $('.lp-help').textContent =
      pads.length === 2
        ? 'LB / RB or L1 / R1 changes your team. Press Menu or Options to start.'
        : pads.length
          ? 'Press A or ✕ on a second controller to join. Press Menu or Options to start.'
          : 'Share one keyboard or press A on Xbox or ✕ on PS5 to join.'
    if (!guide.hidden) {
      guide.innerHTML =
        `<div><b>Controls</b>${drivers.map((d, i) => `<b><em>P${i + 1}</em> ${d.name}</b>`).join('')}</div>` +
        captions
          .map(
            (key, j) =>
              `<div><span>${key}</span>${drivers.map((d) => `<b>${guideKeys[layoutOf(d)][j]}</b>`).join('')}</div>`,
          )
          .join('')
    }
    controls.innerHTML =
      icon(guide.hidden ? 'keys' : 'arrows') +
      (guide.hidden ? 'Controls' : 'Back to setup')
  }
  function highlight(row, show = true) {
    focus = (row + 8) % 8
    const target = $('[data-row-target="' + focus + '"]')
    el.querySelectorAll('.lp-target').forEach((t) =>
      t.classList.remove('lp-target'),
    )
    if (!show) return
    if (el.contains(document.activeElement)) document.activeElement.blur()
    target.classList.add('lp-target')
    target.scrollIntoView({ block: 'nearest' })
  }
  function guideMode(open) {
    if (el.contains(document.activeElement)) document.activeElement.blur()
    guide.hidden = !open
    $('.lp-main').hidden = open
    go.hidden = open
    render()
    highlight(open ? 6 : 7, false)
    el.scrollTop = 0
  }
  function close() {
    el.hidden = true
    io.close()
  }
  function back() {
    if (!guide.hidden) return guideMode(false)
    close()
    handlers.back()
    if (returnTo?.isConnected) returnTo.focus({ preventScroll: true })
  }
  function launch() {
    if (!io.resume()) return
    el.hidden = true
    document.activeElement?.blur()
    handlers.start({
      paint: paint[0],
      paint2: paint[1],
      laps: laps[distance],
      duel: field === 0,
      devices: io.devices(),
    })
  }
  function choose(row, dir = 1, index) {
    if (row === 6) return guideMode(guide.hidden)
    if (row === 7) return launch()
    if (row < 4) {
      const seat = row >> 1
      if (row % 2) return io.cycle(seat, dir)
      do paint[seat] = (paint[seat] + dir + colors.length) % colors.length
      while (paint[seat] === paint[1 - seat])
    } else if (row === 4)
      distance = index ?? (distance + dir + laps.length) % laps.length
    else field = index ?? 1 - field
    render()
  }
  function act(cmd, seat) {
    if (cmd === 'back') return back()
    if (cmd === 'guide') return guideMode(guide.hidden)
    if (!guide.hidden) {
      if (cmd === 'confirm' || cmd === 'start') guideMode(false)
      else if (cmd === 'up' || cmd === 'down')
        el.scrollTop += cmd === 'up' ? -90 : 90
      return
    }
    if (cmd === 'start') return launch()
    if (cmd === 'prev' || cmd === 'next') {
      choose(seat * 2, cmd === 'next' ? 1 : -1)
      // Shoulder shortcuts should not take focus away from Start race.
      return
    }
    if (cmd === 'up' || cmd === 'down')
      return highlight(focus + (cmd === 'up' ? -1 : 1))
    if (cmd === 'confirm') return choose(focus)
    if (focus < 6) choose(focus, cmd === 'left' ? -1 : 1)
    else highlight(focus === 6 ? 7 : 6)
  }
  el.addEventListener('click', (event) => {
    const b = event.target.closest('button')
    if (!b) return
    if (b.matches('.lp-close')) return back()
    const row = +b.dataset.row
    highlight(row, false)
    choose(
      row,
      Number(b.dataset.delta) || 1,
      b.hasAttribute('data-index') ? +b.dataset.index : undefined,
    )
  })
  const key = (e) => {
    if (io.mode() === 'closed') return
    e.stopImmediatePropagation()
    if (e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey)) return
    if (io.mode() === 'lobby' && e.type === 'keydown') {
      for (const [i, d] of io.assigned().entries())
        if (!d.type && Object.values(d).includes(e.code))
          quiet[i] = performance.now() + 450
      if (e.code === 'Tab') {
        e.preventDefault()
        const all = [...el.querySelectorAll('button')].filter(
          (b) => !b.closest('[hidden]'),
        )
        const i = all.indexOf(document.activeElement)
        all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus()
        highlight(focus, false)
        return
      }
      if (
        (e.code === 'Enter' || e.code === 'Space') &&
        el.contains(document.activeElement)
      ) {
        e.preventDefault()
        if (!e.repeat) document.activeElement.click()
        return
      }
    }
    if (
      e.code === 'Tab' ||
      e.code === 'Escape' ||
      e.code === 'Enter' ||
      e.code === 'Space' ||
      e.code.startsWith('Arrow')
    )
      e.preventDefault()
    io.key(e.code, e.type === 'keydown', e.repeat)
  }
  addEventListener('keydown', key, true)
  addEventListener('keyup', key, true)
  addEventListener('blur', io.blur)
  addEventListener('gamepaddisconnected', (e) => io.disconnect(e.gamepad.index))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) io.blur()
  })
  function open() {
    if (io.mode() === 'closed') {
      returnTo = document.activeElement
      const first = colors[options.paint] ? options.paint : 0
      paint = [first, (first + 1) % colors.length]
      distance = laps.includes(options.laps) ? laps.indexOf(options.laps) : 1
    }
    io.open()
    el.hidden = false
    quiet.fill(0)
    document.activeElement?.blur()
    guideMode(false)
  }
  function poll(now) {
    if (io.mode() === 'closed') return false
    if (document.hidden) return true
    io.poll(now, document.hasFocus())
    if (io.mode() === 'lobby') {
      for (const [i, d] of io.assigned().entries()) {
        const p = d.pad
        if (p && (d.mask || Math.abs(p.axes[0]) > 0.35)) quiet[i] = now + 450
        cards[i].classList.toggle('lp-pressed', quiet[i] > now)
      }
    }
    return true
  }
  return {
    open,
    poll,
    close,
    missing: io.missing,
    devices: io.devices,
    read: io.read,
    resume: io.resume,
    feedback: io.feedback,
    vibrate: io.vibrate,
    overlay: io.overlay,
  }
}
