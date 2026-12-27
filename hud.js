import { medals, worldScale, layout, edge } from './course-data.js'
import { cinema } from './box-scene.js'
import { namesOfTyres, pitCall, lastCall, bay, ease } from './pit.js'
import { failures, corners } from './damage.js'
import * as T from 'three'
import { V, clamp, point, at, length, mod, TAU } from './base.js'
import { revs } from './engine.js'
import { gap, lineAt, navigation } from './race.js'
import { envelope } from './driver.js'
import { $, $$ } from './ui.js'
export const format = (s) =>
  Math.floor(s / 60) +
  ':' +
  String(Math.floor(s % 60)).padStart(2, '0') +
  '.' +
  String(Math.floor(s * 1000) % 1000).padStart(3, '0')
export function display(scene) {
  const ctx = $('#map').getContext('2d')
  const xy = (s) => {
    let { x, z } = point(s)
    const scale = (layout === 2 ? 0.465 : 0.515) / worldScale
    return [60 + x * scale, 222 + z * scale]
  }
  let path = new Path2D()
  for (let s = 0; s < length; s += 3) path.lineTo(...xy(s))
  path.closePath()
  function map(r) {
    ctx.clearRect(0, 0, 480, 480)
    for (let [w, col] of [
      [25, '#101521cf'],
      [10, '#e3e6eff5'],
    ]) {
      ctx.strokeStyle = col
      ctx.lineWidth = w
      ctx.stroke(path)
    }
    if (((!r.solo || r.free) && r.laps > 1) || r.player.pit) {
      const [x, y] = xy(-204),
        [ex, ey] = xy(205)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 29, y - 27)
      ctx.lineTo(ex + 29, ey + 27)
      ctx.lineTo(ex, ey)
      ctx.strokeStyle = '#091825'
      ctx.lineWidth = 14
      ctx.stroke()
      ctx.lineWidth = 7
      ctx.strokeStyle = '#36cdff'
      ctx.stroke()
      ctx.fillStyle = '#3ad8ff'
      ctx.fillRect(x + 16, y - 16, 37, 34)
      ctx.fillStyle = '#071222'
      ctx.font = '27px cond'
      ctx.textAlign = 'center'
      ctx.fillText('P', x + 34, y + 11)
    }
    if (r.sc && r.sc < 3) {
      ctx.fillStyle = '#ffcc0a'
      ctx.beginPath()
      ctx.arc(...xy(r.scS), 14, 0, TAU)
      ctx.fill()
    }
    for (let c of [...r.cars, r.player]) {
      let mine = c === r.player
      if ((c.finish || c.cleared) && !mine) continue
      ctx.beginPath()
      const [mx, my] = xy(c.s)
      ctx.arc(
        mx + (c.pit ? clamp((c.x - 5) / 8, 0, 1) * 29 : 0),
        my,
        mine ? 14 : 8,
        0,
        TAU,
      )
      ctx.fillStyle = mine ? '#ff162f' : c.color
      ctx.fill()
      ctx.strokeStyle = mine ? 'white' : '#10131e'
      ctx.lineWidth = mine ? 5 : 3
      ctx.stroke()
    }
  }
  const mat = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.58,
    vertexColors: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1.6,
  })
  const g = new T.BufferGeometry(),
    N = 35
  let coords = new T.BufferAttribute(new Float32Array(N * 18), 3),
    colors = new T.BufferAttribute(new Float32Array(N * 18), 3)
  g.setAttribute('position', coords)
  g.setAttribute('color', colors)
  const ribbon = new T.Mesh(g, mat)
  scene.add(ribbon)
  ribbon.frustumCulled = false
  ribbon.visible = false
  const swatches = [0x40ffc4, 0xffbc19, 0xff2a3e].map((k) => new T.Color(k))
  function line(p) {
    const start = Math.ceil((p.s + 4) / 4) * 4
    for (let j = 0; j < N; j++) {
      let s = start + j * 4,
        ax = lineAt(s),
        z = at(s, ax, 0.056),
        a = at(s, ax - 0.59, 0.056),
        b = at(s, ax + 0.59, 0.056),
        tip = at(s + 1.37, lineAt(s + 1.37), 0.056)
      let inset = at(s + 0.91, lineAt(s + 0.91), 0.056),
        l = at(s + 0.39, ax - 0.59, 0.056),
        q = at(s + 0.39, ax + 0.59, 0.056)
      let v = p.v - envelope(s + 13, p.roadGrip),
        color = swatches[v > 1 ? 2 : v > -9 ? 1 : 0]
      ;[a, l, tip, b, q, tip].forEach((pt, i) => {
        coords.setXYZ(j * 6 + i, pt.x, pt.y, pt.z)
        colors.setXYZ(j * 6 + i, color.r, color.g, color.b)
      })
    }
    coords.needsUpdate = colors.needsUpdate = true
  }
  const leds = Array.from({ length: 15 }, (_, i) => {
    let e = document.createElement('i')
    e.style.setProperty(
      '--led',
      i < 5 ? '#35f9b4' : i < 10 ? '#ff263d' : '#b493ff',
    )
    $('.rev').append(e)
    return e
  })
  let last = -1,
    notice = 0
  let feed = 0
  function news(t, d) {
    $('#raceNews').textContent = t
    feed = d
  }
  function shout(t, d = 1.3) {
    $('#message').textContent = t
    notice = d
  }
  function update(r, options, dt) {
    let p = r.player
    $('#hud').classList.toggle(
      'driver',
      options.camera === 1 && options.quality === 2,
    )
    const turn = navigation(p.s)
    const autoBrake = p.assistBrake > 0.078 && options.brakeHelp
    const needsBrake = options.brakeHelp
      ? autoBrake
      : p.v > envelope(p.s + Math.max(12, p.v * 0.3), p.roadGrip) - 1.1
    const coach = options.line && !options.assist && !p.pit && !p.flag
    const issue = $('#damage')
    const flat = corners.filter((k, i) => p.punctures & (1 << i)).join(' ')
    const report = [
      flat ? flat + ' puncture' : '',
      p.heat > 108
        ? 'Coolant ' + Math.round(p.heat) + '°C'
        : p.cooling > 0.25
          ? 'Cooling leak'
          : '',
      p.gearbox > 0.19 ? 'Gearbox' : '',
      p.broken & 3 ? 'Front wing' : p.front > 0.12 ? 'Front aero' : '',
      p.broken & 4 ? 'Rear wing' : p.rear > 0.12 ? 'Rear aero' : '',
      Math.abs(p.alignment) > 0.17 ? 'Suspension' : '',
      p.floor > 0.16 ? 'Floor' : '',
    ].filter(Boolean)
    issue.hidden = !p.retired && !report.length
    issue.textContent = p.retired
      ? 'OUT  /  ' + failures[p.retired]
      : report.slice(0, 3).join(' · ') +
        (report.length > 3 ? ' +' + (report.length - 3) : '')
    const flag = $('#yellow')
    flag.hidden = !!p.retired || !(p.flag || r.sc || r.green)
    flag.classList.toggle('green', !r.sc && !p.flag && r.green > 0)
    flag.textContent = r.sc
      ? [
          '',
          'Safety car  ·  Hold position',
          'Safety car in this lap',
          'No overtaking until the line',
        ][r.sc]
      : p.flag
        ? 'Yellow flag  ·  No passing  ·  ' + Math.ceil(p.hazard) + ' m'
        : 'Green flag  ·  Racing'
    feed -= dt
    $('#raceNews').hidden = feed <= 0 || !!p.pit || !!p.retired
    $('#pitAsk').hidden = !!(
      p.pit ||
      p.retired ||
      (r.solo && !r.free) ||
      p.laps >= r.laps - 1 ||
      r.countdown > 0
    )
    const left = (p.laps + 1) * length - p.s
    const enterable =
      (!r.solo || r.free) && !p.pit && p.laps < r.laps - 1 && left > 157
    const entry = enterable && left < 540
    const pitDist = Math.max(0, Math.ceil((left - pitCall) / 5) * 5)

    const following = p.pit === 1 && p.pitPos + bay(p.team) < -137
    $('#callPit').textContent = p.requested ? 'Cancel box' : 'Box  B'
    $('#callPit').classList.toggle('approach', entry && !p.requested)
    $('#callPit').disabled =
      left < lastCall && p.laps === r.laps - 2 && !p.requested
    $('#callPit').classList.toggle('ordered', !!p.requested)
    $('#chooseTyre').textContent = namesOfTyres[p.nextTyre] + '  T'
    $('#chooseTyre').style.borderColor = ['#ff2447', '#ffcd28', '#fff'][
      p.nextTyre
    ]
    $('#pitLive').hidden = !p.pit
    $('#hud').classList.toggle('film', cinema(p))
    if (p.pit) {
      const t = p.pitTime
      $('#job').textContent =
        p.pit === 1
          ? following
            ? 'Pit entry'
            : 'Pit lane'
          : p.pit === 3
            ? 'Released'
            : p.pitWait
              ? 'Hold for traffic'
              : t < 0.33
                ? 'On jacks'
                : t < 0.84
                  ? 'Wheels off'
                  : t < 1.42
                    ? 'Wheels on'
                    : t < 1.97
                      ? 'Torque check'
                      : p.pitWing && t < 4.72
                        ? 'Front wing'
                        : 'All clear'
      $('#stopWatch').textContent =
        p.pit === 1 ? Math.round(p.v * 3.6) + ' KM/H' : t.toFixed(2) + ' s'
      $('#laneInfo').textContent =
        p.pit === 1
          ? following
            ? 'Auto  ·  80 km/h limit'
            : 'Box in ' + Math.round(-p.pitPos) + ' m'
          : p.pit === 3
            ? 'Pit exit  ·  Auto'
            : 'Stationary time'
      $('#steps').textContent =
        namesOfTyres[p.oldTyre] +
        '  →  ' +
        namesOfTyres[p.service ? p.compound : p.nextTyre]
      $('#pitLive').classList.toggle('released', p.pit === 3)
    }
    $('#boxMode').textContent = p.retired
      ? 'OFF'
      : p.manual
        ? options.manual === 2
          ? 'PAD'
          : 'MAN'
        : 'AUTO'
    $('#paddles').hidden = !p.manual || !!p.retired
    $('#rubber').textContent = ['S', 'M', 'H'][p.compound]
    $('#rubber').style.color = ['#ff3e55', '#ffd240', 'white'][p.compound]
    $('#temp').textContent = Math.round(p.temperature) + '°C'
    $('#temp').style.color =
      p.temperature > 119
        ? '#ff9753'
        : p.temperature < 80
          ? '#84cbff'
          : '#b5f0d1'
    $('#life').textContent = Math.round((1 - p.wear) * 100) + '%'
    $('#lateral').textContent = (Math.abs(p.lateral) / 9.81).toFixed(1) + ' G'
    $('.pedals b').style.transform = 'scaleX(' + p.pressure + ')'
    $('.pedals span').style.transform = 'scaleX(' + p.throttle + ')'

    const mode = $('#powerMode')
    $('#rpm').textContent = Math.round(p.rpm / 10) * 10 + ' RPM'
    const gearHint =
      p.manual &&
      p.suggested &&
      p.suggested !== p.gear &&
      p.shift <= 0 &&
      !p.overRev &&
      (p.suggested > p.gear || options.manual !== 2)
    mode.textContent = p.retired
      ? 'OFF'
      : gearHint
        ? (p.suggested > p.gear ? '↑ GEAR ' : '↓ GEAR ') + p.suggested
        : autoBrake
          ? 'AUTO BRAKE'
          : p.firing
            ? p.managed
              ? 'ERS · RACE'
              : 'OVERTAKE'
            : p.braking
              ? 'BRAKE ' + Math.round(p.pressure * 100) + '%'
              : 'GAS ' + Math.round(p.throttle * 100) + '%'
    mode.style.color = gearHint
      ? '#ffd463'
      : autoBrake || p.braking
        ? '#ff8690'
        : '#7df6dd'
    const chip = $('#turn')
    chip.hidden =
      turn.metres > 270 ||
      p.retired ||
      p.reverse ||
      r.countdown > 0 ||
      r.finished
    if (!chip.hidden) {
      chip.classList.toggle('brake', needsBrake)
      $('#turn strong').textContent = turn.right ? '↱' : '↰'
      $('#turn small').textContent =
        'TURN ' + String(turn.index).padStart(2, '0')
      // Show the upcoming bend's speed independently of the brake cue.
      // Use the existing braking model for this grip level and round down
      // to keep small temperature changes from making the digits flicker.
      if (coach) {
        const apex = p.s + turn.metres
        const limit = Math.min(
          ...[-12, -6, 0, 6, 12].map((s) => envelope(apex + s, p.roadGrip)),
        )
        const target = Math.floor((Math.min(90, limit) * 3.6) / 5) * 5
        $('#turn small').textContent += '  ·  AIM ' + target + ' KM/H'
      }
      $('#turn b').textContent = needsBrake
        ? autoBrake
          ? 'AUTO BRAKE'
          : 'BRAKE'
        : Math.ceil(turn.metres / 5) * 5 + ' m'
    }
    if (p.pit) chip.hidden = true
    if (entry && !p.retired && !p.reverse && (left < 317 || p.requested)) {
      chip.hidden = false
      chip.classList.remove('brake')
      $('#turn strong').textContent = '↗'
      $('#turn small').textContent = p.requested ? 'AUTO PIT IN' : 'PIT IN'
      $('#turn b').textContent = pitDist ? pitDist + ' m' : 'RIGHT'
    }
    chip.classList.toggle('pitGuide', entry && (left < 317 || !!p.requested))
    const outward = Math.sign(p.x) * p.dx
    const edgeRisk =
      options.line &&
      !options.assist &&
      !p.reverse &&
      p.v > 5 &&
      p.clearance > -1.3 &&
      (p.kerb > 0.05 ||
        (outward > 0.28 && p.clearance < Math.min(3, 0.32 + outward * 0.31)))
    const nearLimit =
      !options.assist && p.slipLoad > 0.62 && Math.abs(p.frontSlip) > 0.033
    const sliding = p.drift >= 0.26 && !p.retired && !p.reverse && !p.pit
    const warning = p.retired
      ? ''
      : p.limiter && p.gear < 8
        ? 'Shift up'
        : p.overRev
          ? 'Shift blocked'
          : p.spin
            ? 'Spin'
            : p.lock > 0.38
              ? 'Lock-up'
              : sliding
                ? 'Drift  ·  ' +
                  Math.round((Math.abs(p.slip) * 180) / Math.PI) +
                  '°'
                : p.slipRatio > 0.45
                  ? 'Wheelspin'
                  : edgeRisk
                    ? (p.x < 0 ? 'Left' : 'Right') +
                      (p.kerb > 0.05 ? ' curb' : ' edge')
                    : nearLimit && options.line
                      ? 'Front grip limit'
                      : ''
    $('#slip').hidden = !warning && !p.reverse && (!p.firing || p.managed)
    $('#slip').textContent = warning
      ? warning
      : p.reverse
        ? 'Reverse'
        : p.firing
          ? 'Deploy'
          : 'Drift'
    $('#trial').hidden = !r.solo || !!p.pit
    $('.standings').hidden = r.solo
    if (r.solo) {
      let time = r.elapsed - p.lapStart
      $('#trial small').textContent = r.free
        ? 'Free drive  /  L' + (p.laps + 1)
        : r.qualifying
          ? 'Qualifying'
          : 'Time trial'
      $('#trial b').textContent = format(time)
      $('#trial em').textContent = r.free
        ? r.trace.best
          ? 'BEST   ' + format(r.trace.best.time)
          : 'UNLIMITED LAPS'
        : r.qualifying
          ? 'ONE LAP'
          : time <= medals[0]
            ? 'GOLD   ' + format(medals[0])
            : time <= medals[1]
              ? 'SILVER   ' + format(medals[1])
              : time <= medals[2]
                ? 'BRONZE   ' + format(medals[2])
                : 'OVERTIME'
    }
    const split = $('#split')
    const d = r.trace.delta
    split.hidden =
      !!p.pit ||
      !!p.retired ||
      r.countdown > 0 ||
      !(r.free || p.fuelStart || (!r.solo && d != null))
    if (!split.hidden) {
      const clean = !r.trace.invalid
      split.textContent =
        'S' +
        r.trace.sector +
        '   ' +
        (clean
          ? d == null
            ? '—'
            : (d < 0 ? '−' : '+') + Math.abs(d).toFixed(3)
          : r.trace.invalid) +
        (p.fuelStart ? '   /   ' + p.fuel.toFixed(1) + ' kg' : '')
      split.style.color =
        clean && d != null ? (d < 0 ? '#81f4cb' : '#ff959b') : '#fff'
    }
    $('.timing').hidden = r.solo
    $('#rank').textContent = String(p.rank).padStart(2, '0')
    $('#lap').textContent = Math.min(options.laps, p.laps + 1)
    $('#total').textContent = ' / ' + options.laps
    $('#time').textContent = format(r.elapsed - p.lapStart)
    $('#best').textContent = r.trace.best
      ? format(r.trace.best.time)
      : '–:––.–––'
    $('#speed').textContent = String(Math.round(p.v * 3.6)).padStart(3, '0')
    $('#gear').textContent = p.retired ? 'N' : p.reverse ? 'R' : p.gear
    $('.ers em').style.width = p.boost + '%'
    $('#energy').textContent = Math.round(p.boost) + '%'
    let rev = revs(p, r.countdown > 0)
    leds.forEach((e, i) => e.classList.toggle('on', i < rev * 15))
    $('#startPanel').hidden = r.countdown <= 0
    let n = clamp(Math.floor((4.25 - r.countdown) / 0.635), 0, 5)
    $$('.lights i').forEach((e, i) => e.classList.toggle('lit', i < n))
    $('#hint').textContent = options.auto
      ? 'Auto-throttle on'
      : matchMedia('(pointer:coarse)').matches
        ? 'Hold gas to launch'
        : options.assist === 2 && options.brakeHelp
          ? 'Hold W · A / D to pass · Full assists'
          : options.assist
            ? '↑  Throttle    A D  Steer    ↓  Brake'
            : '↑ / ↓  Pedals     A / D  Steer'
    if (r.elapsed - last > 0.12 || r.elapsed === 0) {
      const from = clamp(p.rank - 3, 0, 7)
      const pitting = r.cars.filter((c) => c !== p && c.pit && !c.retired)
      const list = $('#inLane')
      list.hidden = !pitting.length
      if (pitting.length)
        list.textContent =
          'PIT  ' +
          pitting
            .slice(0, 2)
            .map((c) => c.name)
            .join(' · ') +
          (pitting.length > 2 ? '  +' + (pitting.length - 2) : '')
      $('#board').innerHTML = r.order
        .slice(from, from + 5)
        .map((c) => {
          let delta = Math.round(Math.abs(c.s - p.s))
          return (
            '<div class="driver ' +
            (c === p ? 'mine' : '') +
            '"><b>' +
            c.rank +
            '</b><i style="background:' +
            c.color +
            '"></i><span>' +
            c.name +
            '</span><em>' +
            (c.pit
              ? ['', 'IN', 'PIT', 'OUT'][c.pit]
              : c === p
                ? ''
                : c.retired
                  ? 'DNF'
                  : c.finish
                    ? 'FIN'
                    : delta + ' m') +
            '</em></div>'
          )
        })
        .join('')
      last = r.elapsed
    }
    notice -= dt
    if (notice <= 0)
      $('#message').textContent =
        r.countdown > 0 || p.retired
          ? ''
          : p.pit
            ? ''
            : entry
              ? p.requested
                ? 'Auto pit entry  ·  ' +
                  namesOfTyres[p.nextTyre] +
                  '  ·  ' +
                  pitDist +
                  ' m'
                : left < lastCall
                  ? 'Pit in  ↗  Follow blue lane'
                  : 'Pit in  ↗  ' +
                    (pitDist ? pitDist + ' m  ·  ' : '') +
                    'B to box'
              : Math.abs(p.x) > edge + 0.3
                ? 'Off track  ·  R to recover'
                : r.elapsed > 2 && p.v < 1 && !p.reverse
                  ? 'Accelerate'
                  : p.requested
                    ? (left < lastCall
                        ? 'Box next lap'
                        : 'Auto pit  ·  ' + pitDist + ' m') +
                      '  ·  ' +
                      namesOfTyres[p.nextTyre]
                    : options.strategy &&
                        !r.solo &&
                        r.laps > 1 &&
                        !p.stops &&
                        r.laps - p.laps === 2
                      ? 'Pit window  ·  B to box'
                      : ''
    map(r)
    guide(p, r, options.line && !$('#hud').classList.contains('clean'))
  }
  function guide(p, r, enabled) {
    ribbon.visible =
      !p.finish &&
      !p.pit &&
      !!enabled &&
      !p.reverse &&
      !p.retired &&
      r.countdown <= 0 &&
      !r.finished
    if (ribbon.visible) line(p)
  }
  return {
    ribbon,
    guide,
    shout,
    news,
    update,
    clear() {
      shout('', 0)
      ribbon.visible = false
      feed = 0
      last = -1
    },
  }
}
