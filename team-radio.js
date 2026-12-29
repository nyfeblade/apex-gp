import { radioCues } from './radio-cues.js'
import { decodeClip } from './audio-source.js'
import { engineer } from './engineer.js'
import { nico, park, objective, two } from './campaign.js'
import { $ } from './ui.js'

// One decoder and one channel. Race flags and driver input take precedence
// over flavour lines. Captions stay available when sound is disabled.
export function teamRadio(audio, options) {
  const panel = $('#mission'),
    caption = $('#radio')
  let decide = engineer(options),
    utterance,
    voice,
    timer,
    decoding,
    lastText,
    transmission = 0
  function stop() {
    transmission++
    clearTimeout(timer)
    if (utterance) {
      utterance = null
      speechSynthesis.cancel()
    }
    if (voice) {
      voice.stop()
      voice.disconnect()
      voice = null
    }
    audio.radio(false)
    caption.hidden = true
  }
  // Only Story supplies a chapter. Guard loading, speech and delayed
  // playback here, including profiles saved with the old Voice setting.
  function audible(r) {
    return (
      r?.chapter &&
      options.engineer === 2 &&
      options.sound &&
      options.effects &&
      audio.ctx
    )
  }
  function load(r) {
    if (audible(r) && !decoding)
      decoding = decodeClip(audio.ctx, DATA.story.radio).catch(() => {
        decoding = null
        return null
      })
  }
  function reset(r) {
    stop()
    panel.hidden = true
    decide = engineer(options)
    lastText = ''
    if (r && audible(r)) {
      if (!r.solo) load(r)
      // Some engines populate the list asynchronously on the first call.
      globalThis.speechSynthesis?.getVoices()
    }
  }
  // Never use a cloud voice or send telemetry to a speech service. A local
  // English voice can read live information absent from the recorded cues.
  function speak(line, stamp) {
    const synth = globalThis.speechSynthesis
    if (
      !synth ||
      synth.speaking ||
      synth.pending ||
      !globalThis.SpeechSynthesisUtterance
    )
      return
    const voices = synth
      .getVoices()
      .filter((v) => v.localService && /^en[-_]/i.test(v.lang))
    const v = voices.find((v) => v.lang === 'en-GB') ?? voices[0]
    if (!v) return
    const speech = new SpeechSynthesisUtterance(line)
    speech.voice = v
    speech.lang = v.lang
    speech.rate = 1.07
    speech.volume = Math.min(1, options.effects / 100)
    speech.onstart = () => {
      if (stamp === transmission) audio.radio(true)
    }
    speech.onend = speech.onerror = () => {
      if (stamp !== transmission) return
      utterance = null
      audio.radio(false)
    }
    utterance = speech
    synth.speak(speech)
  }
  function say(call, r) {
    stop()
    const clip = radioCues[call.id]
    const line = clip?.[2] ?? call.line
    const duration =
      clip?.[1] ?? Math.max(2.4, 0.86 + line.split(' ').length * 0.43)
    const speaker = document.createElement('b')
    speaker.textContent = r.chapter ? 'MARA' : 'PIT WALL'
    const message = document.createElement('span')
    message.textContent = line
    caption.replaceChildren(speaker, message)
    caption.hidden = false
    timer = setTimeout(stop, (duration + 0.24) * 1000)
    if (audible(r)) {
      const stamp = transmission
      if (!clip) return speak(line, stamp)
      load(r)
      decoding.then((buffer) => {
        if (
          stamp !== transmission ||
          caption.hidden ||
          !audible(r) ||
          audio.ctx.state !== 'running'
        )
          return
        if (!buffer) return speak(line, stamp)
        const ctx = audio.ctx,
          t = ctx.currentTime,
          gain = ctx.createGain()
        audio.radio(true)
        clearTimeout(timer)
        timer = setTimeout(stop, (duration + 0.12) * 1000)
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
        voice.start(t, clip[0], duration)
      })
    }
  }
  function update(r) {
    const p = r.player,
      m = r.chapter
    if (options.engineer !== 0) {
      const call = decide(r)
      if (call) say(call, r)
      else if (!caption.hidden && (p.pit || p.retired || r.finished)) stop()
    } else if (!caption.hidden) stop()
    if (r.finished) panel.hidden = true
    if (!m || r.finished) return
    const mate = r.cars[nico],
      rival = r.cars[park]
    const lap = p.laps + 1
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
  }
  return { reset, update, stop }
}
