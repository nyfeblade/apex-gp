import { localHud } from './local-hud.js'
import { localLobby } from './local-lobby.js'
import { localSession } from './session.js'
import { format } from './hud.js'

// This mode owns its assignments, cameras and result screen. Returning to
// the garage never writes either player's settings to a solo save.
export function localPlay(options, views, api) {
  let mode = '',
    setup,
    race
  const racing = () => mode === 'race'
  const panes = [{}, {}]
  function camera(i) {
    if (!racing()) return
    const pane = panes[i]
    pane.camera = (pane.camera + 1) % views.length
    hud.notice(i, views[pane.camera], 0.9)
  }
  function pause() {
    if (!racing()) return
    mode = 'pause'
    inputs.overlay(false)
    api.pause()
    hud.pause(inputs.missing())
  }
  function finish() {
    mode = 'results'
    inputs.overlay(true)
    api.pause()
    hud.finish(race)
  }
  function exit() {
    mode = ''
    inputs.close()
    hud.hide()
    api.home()
    race = null
  }
  function open() {
    if (mode) {
      hud.hide()
      api.home()
      race = null
    }
    mode = 'lobby'
    api.lobby()
    inputs.open()
  }
  function event(type, arg, seat) {
    api.signal(type, seat)
    if (type === 'collision') {
      for (const i of arg.seats) {
        const p = race.players[i]
        panes[i].shake = Math.min(0.198, 0.028 + arg.force * 0.009)
        inputs.vibrate(
          i,
          arg.force / 13,
          arg.force / 10,
          Math.min(465, 72 + arg.force * 16),
          true,
        )
        const part = arg.parts?.find((a) => a.id === p.id)
        if (p.punctures) hud.notice(i, 'Tire losing pressure')
        else if (part)
          hud.notice(
            i,
            part.bits === 4
              ? 'Rear wing lost'
              : part.bits === 7
                ? 'Heavy damage'
                : 'Front wing damage',
          )
        else if (arg.force > 3)
          hud.notice(i, arg.wall ? 'Barrier contact' : 'Contact', 0.7)
      }
    }
    if (seat == null) return
    if (type === 'noStop') hud.notice(seat, arg || 'Pit entry closed')
    if (type === 'pitExit') hud.notice(seat, 'Pit limiter off')
    if (type === 'lap')
      hud.notice(
        seat,
        'Lap ' + race.players[seat].laps + ' · ' + format(arg),
        2.5,
      )
  }
  function start(config) {
    const restarting = config === setup
    setup = {
      ...options,
      ...config,
      devices: inputs.devices(),
      solo: 0,
      practice: 0,
      quali: 0,
      strategy: config.laps === 1 ? 0 : options.strategy,
      seed: 1 + Math.floor(Math.random() * 65535),
    }
    race = localSession(setup, event)
    for (const i of [0, 1]) {
      const pane = panes[i]
      pane.camera = restarting ? pane.camera : 0
      pane.shake =
        pane.boostView =
        pane.camLean =
        pane.heading =
        pane.lookIn =
          0
      pane.driver = {}
      pane.frame = Object.assign(Object.create(race), {
        player: race.players[i],
      })
    }
    mode = 'race'
    api.start(race, panes, setup)
    hud.show(setup)
    hud.update(race)
  }
  const hud = localHud({
    camera,
    pause,
    exit,
    lobby: open,
    resume() {
      if (mode !== 'pause' || !inputs.resume()) return
      mode = 'race'
      hud.resume()
      api.resume()
    },
    restart() {
      if (inputs.resume()) start(setup)
    },
    endRace() {
      if (mode !== 'pause') return
      race.endRace()
      finish()
    },
  })
  const inputs = localLobby(options, {
    camera,
    pause,
    back: exit,
    start,
    action: hud.action,
    changed() {
      hud.connections(inputs.missing(), inputs.devices())
    },
    recover(i) {
      if (!racing() || race.countdown > 0) return
      const p = race.players[i]
      if (p.finish || p.retired) return
      if (!race.recover(i)) return hud.notice(i, 'Wait for a gap')
      panes[i].heading = panes[i].lookIn = panes[i].camLean = 0
      hud.notice(i, p.strikes ? 'Rejoined · damage remains' : 'Back on track')
    },
    shift(dir, i) {
      if (!racing()) return
      const p = race.players[i]
      if (!p.pit && !p.finish && !p.retired) race.shift(dir, i)
    },
    box(i, command) {
      if (racing()) race.box(command, i)
    },
  })
  function update(dt) {
    if (!racing()) return
    for (const [i, pane] of panes.entries()) {
      pane.driver = inputs.read(i)
      pane.manual = race.players[i].manual
    }
    race.update(dt, panes[0].driver, panes[1].driver)
    for (const [i, p] of race.players.entries()) {
      if (p.manual !== panes[i].manual)
        hud.notice(i, p.manual ? 'Manual gears' : 'Automatic gears', 1)
      if (!p.finish) inputs.feedback(i, p)
    }
    hud.update(race)
    if (race.finished) finish()
  }
  return {
    open,
    poll: inputs.poll,
    update,
    active: () => !!mode,
    onTrack: () => !!race,
    panes,
  }
}
