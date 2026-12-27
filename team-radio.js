import { radioCues } from './radio-cues.js'
import { decodeClip } from './audio-source.js'
import { length } from './course-data.js'
import { nico, park, objective, two } from './campaign.js'
import { $ } from './ui.js'

// One decoder and one channel. Race flags and driver input take precedence
// over flavour lines. Captions stay available when sound is disabled.
export function teamRadio(audio, options) {
  const panel = $('#mission'),
    caption = $('#radio')
  let spoken,
    until = 0,
    voice,
    timer,
    decoding,
    lastText,
    transmission = 0
  function stop() {
    transmission++
    clearTimeout(timer)
    if (voice) {
      voice.stop()
      voice.disconnect()
      voice = null
    }
    caption.hidden = true
  }
  function load() {
    if (audio.ctx && options.sound && options.effects && !decoding)
      decoding = decodeClip(audio.ctx, DATA.story.radio).catch(() => {
        decoding = null
        return null
      })
  }
  function reset(r) {
    stop()
    panel.hidden = true
    spoken = new Set()
    lastText = ''
    until = 0
    if (r?.chapter) load()
  }
  function say(id, r) {
    if (spoken.has(id) || (!r.finished && r.elapsed < until)) return
    stop()
    spoken.add(id)
    const [start, duration, line] = radioCues[id]
    until = r.elapsed + duration + 2
    caption.innerHTML = '<b>MARA</b><span>' + line + '</span>'
    caption.hidden = false
    timer = setTimeout(stop, (duration + 0.24) * 1000)
    if (options.sound && options.effects && audio.ctx) {
      load()
      const stamp = transmission
      decoding.then((buffer) => {
        if (
          !buffer ||
          stamp !== transmission ||
          caption.hidden ||
          !options.sound ||
          audio.ctx.state !== 'running'
        )
          return
        const ctx = audio.ctx,
          t = ctx.currentTime,
          gain = ctx.createGain()
        voice = ctx.createBufferSource()
        voice.buffer = buffer
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(
          (0.93 * options.effects) / 100,
          t + 0.018,
        )
        gain.gain.setValueAtTime(
          (0.93 * options.effects) / 100,
          t + duration - 0.042,
        )
        gain.gain.linearRampToValueAtTime(0, t + duration)
        voice.connect(gain).connect(audio.mixOut)
        voice.start(t, start, duration)
      })
    }
  }
  function update(r) {
    const p = r.player,
      m = r.chapter
    if (r.finished) {
      panel.hidden = true
      if (!r.qualifying)
        say(p.retired ? 'dnf' : p.rank === 1 ? 'win' : 'finish', r)
      else stop()
      return
    }
    const mate = r.cars[nico],
      rival = r.cars[park]
    const lap = p.laps + 1,
      left = lap * length - p.s
    const inWindow = m.stopLap === lap && !p.pit && !p.stops
    const lost = (m.kind === 'duel' || m.kind === 'clean') && p.strikes
    const target = r.qualifying
      ? 'Set your grid time'
      : lost
        ? 'Contact   ·   Target missed'
        : inWindow && !p.requested
          ? 'Box this lap  ·  B / D-pad ↑'
          : m.goal
    const met =
      !r.qualifying &&
      objective(m, {
        pos: p.rank,
        mate: mate.retired ? 0 : mate.rank,
        rival: rival.retired ? 0 : rival.rank,
        contact: p.strikes,
        grid: m.slot,
        pitLap: r.firstBoxLap,
      })
    const note =
      two(m.index + 1) +
      '  /  ' +
      (r.qualifying
        ? 'Qualifying'
        : mate.retired
          ? 'Nico out'
          : 'Nico P' + mate.rank)
    const label = '<small>' + note + '</small><span>' + target + '</span>'
    if (lastText !== label) panel.innerHTML = lastText = label
    panel.classList.toggle('onTarget', met)
    panel.hidden = !!p.pit
    if (r.qualifying || p.retired || p.finish) return
    if (r.countdown > 0) {
      say(m.index === 0 ? 'radio' : m.index === 7 ? 'final' : 'grid', r)
      return
    }
    if (p.pit || r.sc || r.yellow) return
    if (inWindow && !p.requested && left < 1250 && left > 315)
      return say('box', r)
    if (r.elapsed < 18 && m.weather === 2 && !spoken.has('rain'))
      return say('rain', r)
    if (r.laps > 1 && lap === r.laps && !spoken.has('last'))
      return say('last', r)
    if (
      r.elapsed > 10 &&
      !mate.retired &&
      !mate.pit &&
      mate.s > p.s &&
      mate.s - p.s < 28 &&
      mate.rank === p.rank - 1 &&
      m.kind !== 'yield' &&
      m.kind !== 'pair'
    )
      say('mate', r)
  }
  return { reset, update, stop }
}
