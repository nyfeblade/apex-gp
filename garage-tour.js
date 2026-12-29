import * as T from 'three'
import { V, clamp } from './base.js'
import { filmSet } from './story-set.js'
import { rigLights } from './story-camera.js'
import { teamRig } from './crew.js'
import { names, colors, short, numbers } from './livery.js'
import { circuitNames } from './course-data.js'
import { careerProfile } from './championship.js'
import { createPodium } from './podium.js'

// The camera travels down the clear working aisle. The last two metres
// are a separate path over the sidepod and through the open halo.
function pitBox(renderer, factory, options, post, round) {
  const id = round.paint,
    colour = colors[id]
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(55, 1, 0.035, 2500)
  const light = rigLights(scene, options.quality)
  const set = filmSet(scene, factory, {
    layout: round.layout,
    id,
    css: colour,
    colour: new T.Color(colour).getHex(),
    numbers: numbers[id],
    name: names[id].toUpperCase(),
    code: short[id],
  })
  const plan = {
    weather: round.weather === 3 ? 0 : round.weather,
    phase: 'scene',
    chapter: round.round - 1,
  }
  light(plan)
  set.update(plan)
  const probe = new T.WebGLCubeRenderTarget(128, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const reflection = new T.CubeCamera(0.15, 36, probe)
  reflection.position.set(0, 1.2, -1.67)
  reflection.update(renderer, scene)
  scene.environment = probe.texture
  const car = factory.create(colour, numbers[id][0], false, true)
  car.move(0, 0, 0)
  car.helmet.visible = false
  car.root.rotation.y = Math.PI / 2
  car.root.position.set(0, 0.008, -1.67)
  const group = new T.Group()
  const crew = teamRig(group, factory.badges, true)
  scene.add(car.root, group)
  const path = new T.CatmullRomCurve3([
    V(-4.1, 1.61, 1.89),
    V(-2.91, 1.61, 1.61),
    V(-1.48, 1.61, 1.57),
    V(0.15, 1.61, 1.55),
    V(1.26, 1.61, 1.49),
    V(2.58, 1.61, 1.21),
  ])
  const enter = new T.CatmullRomCurve3([
    path.getPoint(0.56),
    V(0.15, 1.62, 0.2),
    V(0.26, 1.95, -0.67),
    V(0.14, 1.75, -1.61),
    V(0.04, 1.23, -1.67),
    V(0, 0.81, -1.67),
  ])
  let station = 0,
    t = 0,
    focus = 0.17,
    advance = 0,
    from = 0,
    gate = 0,
    drag = 0
  const aim = V()
  function motion(dt, planIndex, launch) {
    t += dt
    set.update({ ...plan, t })
    if (launch > 0) {
      if (!gate) from = station
      gate = launch
      const walk = T.MathUtils.smoothstep(gate, 0, 0.4)
      const body = T.MathUtils.smoothstep(gate, 0.38, 1)
      station = T.MathUtils.lerp(from, 0.56, walk)
      path.getPoint(station, camera.position)
      if (body > 0) enter.getPoint(body, camera.position)
      aim.set(-0.18 - 0.97 * body, 0.58 + 0.15 * body, -1.56 - body * 0.11)
    } else {
      const dx = clamp(focus - station, -0.21 * dt, 0.21 * dt)
      station += dx
      advance += Math.abs(dx) * 40
      path.getPoint(station, camera.position)
      camera.position.y +=
        Math.sin(advance * 2) * 0.022 + 0.004 * Math.cos(t * 2.3)
      camera.position.x += Math.cos(advance) * 0.018
      aim.set(-0.9 + station * 0.3, 0.78, -1.27)
    }
    camera.aspect = innerWidth / innerHeight
    camera.fov = clamp(
      47 + Math.max(0, 1.72 - camera.aspect) * 20 + gate * 19,
      45,
      78,
    )
    camera.updateProjectionMatrix()
    camera.lookAt(aim)
    const pulse = Math.sin(3.8 * t)
    crew.begin(colour, 0xdde8ef, t, id)
    // Each mechanic has a fixed workspace outside the walking aisle.
    for (const [x, z, s] of [
      [-1.745, -0.19, 1],
      [1.775, -0.19, -1],
    ]) {
      const hand = V(x + 0.15 * s, 0.57 + 0.025 * pulse, -0.55)
      const other = V(x - 0.14 * s, 0.54 - 0.036 * pulse, -0.55)
      crew.mechanic(
        x,
        z,
        V(0, 0, -1),
        0.266,
        0.688,
        s > 0 ? [hand, other] : [other, hand],
        false,
        { focus: hand, twist: 0.062 * pulse },
      )
    }
    const x = 3.05,
      z = -0.24
    crew.mechanic(
      x,
      z,
      V(-0.89, 0, 0.456),
      0.06,
      0.956,
      [
        V(x - 0.37, 1.22 + 0.05 * pulse, z + 0.058),
        V(x - 0.25, 1.23, z + 0.34),
      ],
      false,
      { focus: camera.position, twist: 0.075 * Math.sin(2 * t) },
    )
    crew.end()
    for (const wheel of Object.values(car.wheels))
      wheel.children[0].material = factory.tyre(id, planIndex)
    post(0, 0, options.quality, false, false, 0, false, 1, {
      scene,
      camera,
      studio: true,
    })
  }
  return {
    motion,
    reset() {
      station = gate = advance = 0
      t = 0
      focus = 0.17
    },
    move(n) {
      focus = clamp(n + focus, 0, 1)
    },
    drag(x) {
      drag = x
    },
    pan(x) {
      focus = clamp(focus + (drag - x) / innerWidth, 0, 1)
      drag = x
    },
  }
}
const strategies = [
  [
    'Attack',
    'Start on softs with the attack map. Protect the rear tyres on exit. Box early for mediums.',
    0,
    2,
  ],
  [
    'Balanced',
    'Start on mediums. Use race power and switch to softs for the last stint.',
    1,
    1,
  ],
  [
    'Extend',
    'Take the hard tyre and save fuel. Stay out for clean air, then switch to softs.',
    2,
    0,
  ],
]
function briefing(i, grid, weather) {
  const power = [
    'Attack in short bursts. Watch the engine temperature.',
    'Use race power. Keep the rear tyres cool.',
    'Save fuel and keep the car settled.',
  ][i]
  if (weather === 2)
    return 'Wets are fitted. Stay clear of standing water. ' + power
  if (!grid)
    return [
      'Soft tyres, attack map. Bring the tyres up to temperature and push for one timed lap.',
      'Mediums and race power. Keep your line tidy and carry speed onto the straight.',
      'Hard tyres and the fuel-saving map. A cautious lap could cost us grid position.',
    ][i]
  if (weather === 3)
    return (
      ['Softs. ', 'Mediums. ', 'Hards. '][i] +
      'Expect a shower. Check the pit wall tyre call before boxing. ' +
      power
    )
  return strategies[i][1]
}
export function weekendStage(renderer, factory, options, post, radio, audio) {
  let room, podium, session
  const host = document.createElement('section')
  host.id = 'pitVisit'
  host.hidden = true
  document.body.append(host)
  const find = (id) => host.querySelector(id)
  function close(cancel = false) {
    const s = session
    if (!s) return
    radio.stop()
    if (s.results) {
      podium?.close()
      s.stopCrowd?.()
    }
    host.hidden = true
    host.className = ''
    host.replaceChildren()
    session = null
    const plan = strategies[s.selected]
    if (cancel && !s.results) s.cancel()
    else s.go(plan[2], plan[3])
  }
  function advance() {
    if (!session) return
    if (session.results || session.launch || options.scenes === 0)
      return close()
    session.launch = 0.0001
    host.classList.add('boarding')
  }
  function select(i) {
    session.selected = (i + 3) % 3
    const text = briefing(session.selected, session.grid, session.round.weather)
    find('p').textContent = text
    radio.brief(text)
    host
      .querySelectorAll('nav button')
      .forEach((b, n) =>
        b.setAttribute('aria-pressed', String(n === session.selected)),
      )
  }
  function arrive(round, grid, go, cancel) {
    const profile = careerProfile()
    if (options.sound) audio.init()
    factory.wet(round.weather === 2)
    session = { round, grid, go, cancel, selected: grid ? 1 : 0, launch: 0 }
    host.hidden = false
    host.innerHTML = `<div class="pitHeader"><b>ROUND 0${round.round} &nbsp;/&nbsp; ${circuitNames[round.layout].toUpperCase()}</b><button data-back>Standings &nbsp; ×</button></div>
     <div class="pitBrief"><small></small><strong></strong><div class="engineerNote">RACE ENGINEER</div><p></p>
      <nav>${strategies.map(([title]) => '<button>' + title + '</button>').join('')}</nav>
      <button data-go></button></div>
      <footer><button data-left>‹</button> WALK &nbsp; A / D <button data-right>›</button><span></span></footer>`
    const status = grid ? 'Race  ·  P' + (grid.indexOf(7) + 1) : 'Qualifying'
    find('strong').textContent = status
    find('small').textContent =
      names[round.paint] +
      '   /   ' +
      ['Clear', 'Sunset', 'Rain', 'Showers'][round.weather] +
      '   /   ' +
      round.laps +
      ' laps'
    find('footer span').textContent =
      'CONTRACT   ' +
      profile.points +
      ' / ' +
      profile.target +
      ' PTS    •    REPUTATION   ' +
      profile.reputation
    find('[data-go]').textContent = grid
      ? 'Take the grid   ›'
      : 'Start qualifying   ›'
    find('[data-go]').onclick = advance
    find('[data-back]').onclick = () => close(true)
    find('[data-left]').onclick = () => room?.move(-0.23)
    find('[data-right]').onclick = () => room?.move(0.23)
    host
      .querySelectorAll('nav button')
      .forEach((b, n) => (b.onclick = () => select(n)))
    select(session.selected)
  }
  function ceremony(r, done) {
    const rank = r.player.rank
    session = { results: r, go: done, selected: 1 }
    host.className = 'ceremony'
    host.innerHTML =
      '<div class="pitHeader"><b>CHAMPIONSHIP  /  PODIUM</b><button data-go>Results   ›</button></div><footer></footer>'
    find('footer').textContent =
      'P' +
      rank +
      '   /   ' +
      names[r.player.team] +
      '   •   ' +
      circuitNames[options.layout]
    find('[data-go]').onclick = () => close()
    host.hidden = false
  }
  host.onpointerdown = (e) => {
    if (e.target === host && !session?.results && room) {
      room.drag(e.clientX)
      host.setPointerCapture(e.pointerId)
    }
  }
  host.onpointermove = (e) => {
    if (host.hasPointerCapture(e.pointerId)) room?.pan(e.clientX)
  }
  function draw(dt) {
    const s = session
    if (!s.ready) {
      if (s.results) {
        podium ??= createPodium(renderer, factory, options, post)
        podium.start(s.results)
        s.stopCrowd = audio.celebrate()
      } else {
        if (!room || room.id !== s.round.paint) {
          room = pitBox(renderer, factory, options, post, s.round)
          room.id = s.round.paint
        }
        room.reset()
      }
      s.ready = true
      dt = 0
    }
    if (s.results) return podium.draw(dt)
    if (s.launch > 0) {
      s.launch += dt / (options.scenes === 2 ? 4.6 : 2.85)
      if (s.launch >= 1) return close()
    }
    room.motion(dt, strategies[s.selected][2], s.launch)
  }
  function key(code) {
    if (code === 'Escape') return close(true)
    if (code === 'Enter' || code === 'Space') return advance()
    if (session.results || session.launch) return
    if (code === 'KeyA' || code === 'KeyD')
      room?.move(code === 'KeyA' ? -0.21 : 0.21)
    if (code === 'ArrowLeft' || code === 'ArrowRight')
      select(session.selected + (code === 'ArrowLeft' ? -1 : 1))
  }
  function pad({ edge, x, dt }) {
    if (edge(1)) return close(true)
    if (edge(0) || edge(9)) return advance()
    if (session.results || session.launch) return
    if (edge(14) || edge(15)) select(session.selected + (edge(14) ? -1 : 1))
    if (Math.abs(x) > 0.17) room?.move(x * 0.52 * dt)
  }
  return { active: () => !!session, arrive, ceremony, draw, key, pad }
}
