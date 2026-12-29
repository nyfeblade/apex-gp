// Live steering wheel display. The driver can keep steering while stepping
// through settings. Each change is sampled with the next set of pedal inputs.
import { tearOff, visorState } from './rain-optics.js'
import { $ } from './ui.js'
import { namesOfTyres } from './pit.js'

const percent = (v) => Math.round((v || 0) * 100) + '%'
const maps = ['Save', 'Race', 'Attack']
export function wheelMenu(api, options) {
  const panel = document.createElement('div')
  panel.id = 'dashPanel'
  panel.hidden = true
  panel.innerHTML = `<div class="instrumentHead"><strong>CAR STATUS</strong><button data-key="KeyI" aria-label="Close wheel menu">×</button></div>
    <div class="axles"></div><div class="sensors"></div>
    <div class="rotary"><button data-key="Comma" aria-label="Reduce setting">−</button><button data-key="KeyU" title="Next item (U)"><small></small><b></b></button><button data-key="Period" aria-label="Increase setting">+</button></div>
    <footer><span>U · NEXT</span><span>, . · ADJUST</span><button data-key="KeyV">V · TEAR-OFF</button></footer>`
  $('#pitAsk').append(panel)
  const sectors = ['FL', 'FR', 'RL', 'RR'].map((id) => {
    const node = document.createElement('div')
    node.innerHTML = '<b>' + id + '</b><span></span><small></small>'
    panel.querySelector('.axles').append(node)
    return node
  })
  const rows = ['Front brake bias', 'Engine map', 'Next tyres']
  const sensor = panel.querySelector('.sensors')
  const main = panel.querySelector('.rotary small')
  const value = panel.querySelector('.rotary b')
  const label = $('#dashSwitch')
  let bias, map, turn, selected, time, peel
  function reset() {
    bias = options.bias || 56
    map = options.engineMap ?? 1
    turn = selected = time = peel = 0
    panel.hidden = true
    label.setAttribute('aria-expanded', 'false')
  }
  function key(code) {
    const r = api.session()
    if (!r?.player || r.player.retired) return false
    const p = r.player
    if (code === 'KeyV') {
      if (tearOff(p, r.elapsed)) {
        peel = 1
        turn = -1
        label.textContent = 'Clear'
      }
    } else if (code === 'KeyI') {
      panel.hidden = !panel.hidden
      label.setAttribute('aria-expanded', String(!panel.hidden))
    } else if (code === 'KeyU') {
      if (!panel.hidden) selected = (selected + 1) % rows.length
      panel.hidden = false
      label.setAttribute('aria-expanded', 'true')
    } else if (!panel.hidden && (code === 'Period' || code === 'Comma')) {
      turn = code === 'Period' ? 1 : -1
      if (selected === 0) bias = Math.min(60, Math.max(50, bias + turn))
      if (selected === 1) map = (map + turn + maps.length) % maps.length
      if (selected === 2) {
        const n = options.weather === 3 ? 5 : 3
        for (let j = 0; j < (turn > 0 ? 1 : n - 1); j++) r.box(2)
      }
    } else return false
    time = 0
    return true
  }
  label.onclick = () => key('KeyI')
  panel.onclick = (e) => {
    const k = e.target.closest('button')?.dataset.key
    if (k) key(k)
  }
  function pad(edge) {
    if (edge(13)) return key('KeyI')
    if (panel.hidden) return false
    if (edge(12)) return key('KeyU')
    if (edge(14)) return key('Comma')
    if (edge(15)) return key('Period')
    if (edge(3)) return key('KeyV')
    return false
  }
  function update(r, dt) {
    turn *= Math.exp(-dt * 8)
    time -= dt
    peel -= dt
    if (time > 0) return
    time = 0.13
    const p = r.player
    const alert =
      p.heat > 111
        ? 'ENGINE HOT'
        : p.fade > 0.045
          ? 'HOT'
          : p.reliability < 0.64
            ? 'CHECK'
            : null
    const title = peel > 0 ? 'Clear' : alert || 'MFD · I'
    if (label.textContent !== title) label.textContent = title
    label.classList.toggle('warning', !!alert)
    if (panel.hidden) return
    main.textContent = rows[selected]
    value.textContent = [bias + '%', maps[map], namesOfTyres[p.nextTyre]][
      selected
    ]
    sectors.forEach((node, i) => {
      const id = node.firstChild.textContent
      const values = ['Inner', 'Centre', 'Outer'].map((k) =>
        Math.round(p['temp' + id + k] ?? p.temperature),
      )
      if (!(i % 2)) values.reverse()
      const brake = Math.round(p['brake' + id] || 0)
      node.children[1].textContent = values.join(' ') + '°'
      node.children[2].textContent = 'BRAKE ' + brake + '°'
      node.children[2].classList.toggle('warning', brake > 960)
    })
    const live = options.weather === 3
    sensor.textContent =
      (live
        ? 'Rain ' + percent(r.rain) + '   ·   Surface ' + percent(p.water)
        : 'Front aero ' +
          Math.round(p.aeroBalance ?? 45) +
          '%   ·   Visor ' +
          percent(visorState(p, r.elapsed).y)) +
      '\n' +
      (p.fuelStart ? p.fuel.toFixed(1) + ' kg   ·   ' : '') +
      'PU ' +
      Math.round(p.heat ?? 92) +
      '°   ·   Life ' +
      percent(p.reliability ?? 1)
    sensor.classList.toggle('warning', p.heat > 111)
  }
  reset()
  return {
    update,
    reset,
    key,
    pad,
    active: () => !panel.hidden,
    inputs: () => ({ brakeBias: bias, engineMap: map, mfdTurn: turn }),
  }
}
