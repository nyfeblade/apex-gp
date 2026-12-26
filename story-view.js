import { exportPerformance } from './story-performance.js'
import { $, icon } from './ui.js'
import { layout } from './course-data.js'
import {
  events,
  mission,
  levels,
  tires,
  weather,
  newStory,
  key,
  progress,
  validStory,
  two,
  ending,
  outcome,
  lockResult,
  evaluate,
  pilot,
  nico,
} from './campaign.js'

const rank = (n) => (n ? 'P' + n : 'DNF')
const laps = (n) => n + (n === 1 ? ' lap' : ' laps')
const distances = ['Sprint · 1–3 laps', 'Long · 3–5 laps']
const book = 'The Second Seat'
function read(storage) {
  try {
    const data = JSON.parse(window[storage].getItem(key))
    if (validStory(data)) return data
  } catch {}
}
export function storyView(launch, cinema) {
  const root = $('#story'),
    banner = $('#campaign')
  let s = read('sessionStorage') || read('localStorage')
  let difficulty = 1,
    distance = 0,
    back,
    actions = [],
    warning = '',
    homeLayout = layout
  try {
    if (globalThis.APEX_STORY)
      homeLayout = Number(
        sessionStorage.getItem(key + '-origin') ?? s?.origin ?? 1,
      )
    else sessionStorage.setItem(key + '-origin', String(layout))
  } catch {
    homeLayout = s?.origin ?? layout
  }
  const current = () => events[s?.rounds.length || 0]
  const visible = () => !root.hidden
  function save(next) {
    if (!validStory(next)) throw Error('Invalid story checkpoint')
    s = next
    warning = ''
    const copy = JSON.stringify(s)
    try {
      localStorage.setItem(key, copy)
      sessionStorage.removeItem(key)
    } catch {
      try {
        sessionStorage.setItem(key, copy)
        warning = 'Saved for this tab only'
      } catch {
        warning = 'Storage blocked · Enable site storage to travel'
      }
    }
    label()
  }
  function label() {
    $('#campaign small').textContent = s
      ? current()
        ? 'Continue story  /  ' + two(s.rounds.length + 1)
        : 'Story  /  Complete'
      : 'Story campaign'
  }
  banner.style.setProperty('--shot', 'url("' + DATA.story.duel + '")')
  banner.onclick = resume
  label()
  function travel(hash) {
    try {
      history.replaceState(null, '', '#' + hash)
    } catch {
      location.hash = hash
    }
    location.reload()
  }
  function hide() {
    cinema.close()
    root.hidden = true
    root.replaceChildren()
    $('#home').inert = $('.tools').inert = false
  }
  function leave() {
    if (globalThis.APEX_STORY) return travel(String(homeLayout))
    hide()
    banner.focus({ preventScroll: true })
  }
  const eyebrow = (t) => '<div class="stEyebrow">' + t + '</div>'
  const title = (t) => '<h2>' + t + '</h2>'
  const text = (t) => '<p>' + t + '</p>'
  const row = (...args) => '<div class="stRow">' + args.join('') + '</div>'
  const numbers = (pairs) =>
    '<div class="stNumbers">' +
    pairs
      .map(([n, k]) => '<div><b>' + n + '</b><small>' + k + '</small></div>')
      .join('') +
    '</div>'
  const button = (caption, fn, style = '', more = '') => {
    actions.push(fn)
    return (
      '<button type="button" class="' +
      style +
      '" data-event="' +
      (actions.length - 1) +
      '" ' +
      more +
      '>' +
      caption +
      '</button>'
    )
  }
  const main = (label, fn) => button(label + icon('arrows'), fn, 'stPrimary')
  const nav = (label, fn) => button(label, fn, 'stNav')
  function page(photo, kind, body, options = {}) {
    const {
      exit = leave,
      mode = s
        ? current()
          ? 'Chapter ' + two(s.rounds.length + 1) + ' / 08'
          : 'Epilogue'
        : 'Story campaign',
      extras = '',
    } = options
    cinema.close()
    back = exit
    root.hidden = false
    $('#home').inert = $('.tools').inert = true
    const bar = s
      ? '<div class="stChapters">' +
        events
          .map(
            (e, i) =>
              '<b class="' +
              (i < s.rounds.length
                ? 'done'
                : i === s.rounds.length
                  ? 'now'
                  : '') +
              '"></b>',
          )
          .join('') +
        '</div>'
      : ''
    const x = button(icon('x'), leave, 'stClose', 'aria-label="Exit story"')
    const callbacks = actions
    actions = []
    root.className = 'stPage ' + kind
    root.innerHTML =
      '<img class="stPhoto" alt=""><div class="stShade"></div>' +
      '<div class="stTop"><div class="stBrand"><i></i>APEX<span>GP</span></div><span class="stName">' +
      book +
      '</span><div class="stIndex">' +
      mode +
      bar +
      '</div>' +
      x +
      '</div>' +
      '<div class="stContent"><div class="stBody">' +
      body +
      '</div></div>' +
      '<div class="stFoot"><span class="' +
      (warning ? 'stAlert' : '') +
      '">' +
      (warning ||
        (s
          ? 'Veloce  /  27   ·   ' +
            levels[s.difficulty] +
            '   ·   ' +
            (s.distance ? 'Long' : 'Sprint')
          : 'Veloce Racing    /    Car 27')) +
      '</span>' +
      extras +
      '</div>'
    root.querySelector('img').src = DATA.story[photo]
    for (const b of root.querySelectorAll('button'))
      b.onclick = callbacks[b.dataset.event]
    const focus =
      root.querySelector('.stPrimary,.stOption') ||
      root.querySelector('.stBody button')
    focus?.focus({ preventScroll: true })
  }
  function select(name, all, chosen, set) {
    return (
      '<div class="stSelect"><small>' +
      name +
      '</small><div>' +
      all
        .map((v, i) =>
          button(
            v,
            () => {
              set(i)
              intro()
            },
            'stSelectItem',
            'aria-pressed="' + (i === chosen) + '"',
          ),
        )
        .join('') +
      '</div></div>'
    )
  }
  function intro() {
    page(
      'cover',
      'stIntro',
      eyebrow('Eight races  /  One contract') +
        title('The second<br><em>seat</em>') +
        text(
          'You’re Veloce’s reserve driver. Nico Reyes, your best friend since karting, drives the other car. Only one of you gets to stay.',
        ) +
        select('Rivals', levels, difficulty, (i) => (difficulty = i)) +
        select('Distance', distances, distance, (i) => (distance = i)) +
        row(
          main('Start story', () => {
            save(newStory(difficulty, distance, homeLayout))
            scene(0)
          }),
          nav('Back', leave),
        ),
      { extras: nav('Motion credits', credits) + nav('How it works', guide) },
    )
  }
  function credits() {
    const desktop = location.protocol === 'apex:'
    page(
      'pit',
      'stGuide stCredits',
      eyebrow('The Second Seat') +
        title('Motion credits') +
        text(
          'Walks and gestures use motion capture from the Carnegie Mellon Graphics Lab, adapted for the garage. The database was created with funding from NSF EIA-0196217.',
        ) +
        text(
          'Facial movement comes from filmed CREMA-D performances by Cao et al. (2014). We retimed the expressions and matched the lips to the game’s synthetic voices. The characters use MakeHuman models.',
        ) +
        text(
          'Adapted CREMA-D data · ODbL 1.0 and DbCL 1.0<br><small>opendatacommons.org/licenses/odbl/1-0/<br>opendatacommons.org/licenses/dbcl/1-0/</small>',
        ) +
        (desktop
          ? text(
              'The playtest folder includes performances.json and the source notices.',
            )
          : '') +
        row(
          main('Back', resume),
          desktop ? '' : nav('Save motion data', exportPerformance),
        ),
      { exit: resume },
    )
  }
  function guide() {
    page(
      'pit',
      'stGuide',
      eyebrow('Driver briefing') +
        title('Your contract') +
        text(
          'Outscore Nico Reyes over eight races. Ties go to the best finishing record, then to you if you met four targets. A title, a move to Vertex or an ally in the garage can change the deal.',
        ) +
        text(
          'Your decisions set your tires and goals. Racing incidents count against clean drives. A retirement scores zero, but the story continues. You can retry before accepting a result.',
        ) +
        text(
          'Choices, qualifying grids and results save in this browser. Leaving during a drive returns you to the grid. Your championship is separate.',
        ) +
        row(main('Back', resume)),
      { exit: resume, extras: nav('Motion credits', credits) },
    )
  }
  function info(m) {
    return m.track + '   /   ' + weather[m.weather] + '   /   ' + laps(m.laps)
  }
  function status() {
    const p = progress(s)
    return numbers([
      [p.player.points, 'You'],
      [p.mate.points, 'Nico'],
      [p.goals + '/' + s.rounds.length, 'Targets'],
      [p.relationship, 'With Nico'],
    ])
  }
  function hub() {
    const m = mission(s, 0)
    page(
      m.photo,
      'stHub',
      eyebrow(info(m)) +
        title(m.title) +
        text(m.location) +
        (s.rounds.length
          ? status()
          : text(
              'One contract left. Beat Nico in the standings or find another way onto the grid.',
            )) +
        row(
          main('Play chapter', () => scene(0)),
          nav('Season record', record),
        ),
      { extras: nav('Contract', guide) + nav('New story', reset) },
    )
  }
  function scene(index, final = false) {
    cinema.play(
      s,
      final ? 'ending' : 'scene',
      final ? complete : decide,
      final ? complete : hub,
    )
  }
  function decide() {
    const m = mission(s, 0)
    const prev = () => scene(0)
    const choices = m.choices.map((_, i) => {
      const a = mission(s, i)
      return button(
        '<small>0' +
          (i + 1) +
          '</small><span><strong>' +
          a.label +
          '</strong><span>' +
          a.goal +
          '</span></span><b class="stTyre t' +
          a.compound +
          '">' +
          tires[a.compound][0] +
          '</b>',
        () => {
          save({ ...s, pick: i })
          prepare()
        },
        'stOption',
      )
    })
    page(
      m.photo,
      'stDecide',
      eyebrow(info(m)) +
        title(m.title) +
        text('Choose your race plan. Your call is saved for this chapter.') +
        choices.join('') +
        row(nav('Replay scene', prev)),
      { exit: prev },
    )
  }
  function prepare() {
    const m = mission(s)
    if (!globalThis.APEX_STORY || layout !== m.layout) {
      if (!warning.startsWith('Storage blocked'))
        return travel('story-' + m.layout)
    }
    brief()
  }
  function brief() {
    const m = mission(s)
    const details = m.stop
      ? 'Press B or D-pad up before pit entry on lap ' +
        m.stopLap +
        '. The crew will guide you in on the right. Skipping the stop costs 25 seconds.'
      : !m.grid
        ? 'One flying lap sets your grid position. A missed time puts you at the back.'
        : m.kind === 'yield'
          ? 'Keep car 92 ahead of you and finish in the top ten.'
          : m.kind === 'pair'
            ? 'You and Nico both need a top-ten finish.'
            : 'Your teammate is Nico Reyes in car 92. Inez Park drives for Vertex.'
    page(
      m.photo,
      'stGrid',
      eyebrow(info(m)) +
        title(m.title) +
        '<div class="stTarget"><small>' +
        m.label +
        '</small><strong>' +
        m.goal +
        '</strong></div>' +
        numbers([
          [m.slot ? 'P' + m.slot : '1 lap', m.slot ? 'On grid' : 'Qualifying'],
          [tires[m.compound], 'Start tires'],
          [m.stop ? 'Lap ' + m.stopLap : 'Optional', 'Pit stop'],
        ]) +
        text(details) +
        row(
          main(m.grid ? 'Start race' : 'Qualify', () => {
            if (!globalThis.APEX_STORY || layout !== m.layout) return prepare()
            hide()
            launch(m)
          }),
          nav('Season record', record),
        ),
      { extras: nav('Contract', guide) + nav('New story', reset) },
    )
  }
  function debrief() {
    cinema.play(s, 'debrief', results, results)
  }
  function results() {
    const m = mission(s),
      a = evaluate(s, s.pending)
    const photo = m.photo
    const details = ['P' + a.grid + ' start']
    if (!a.pos) details.push('Order at retirement')
    else if (m.stop)
      details.push(a.pitLap ? 'Stopped lap ' + a.pitLap : 'No stop')
    else if (['clean', 'duel'].includes(m.kind))
      details.push(a.contact ? 'Contact recorded' : 'Clean drive')
    else if (m.kind === 'gain')
      details.push(
        (a.grid - a.pos >= 0 ? '+' : '') + (a.grid - a.pos) + ' places',
      )
    if (m.index === 5 && m.pick === 1)
      details.push(a.success ? 'Vertex offer' : 'Offer lost')
    else if (a.bond) details.push(a.bond > 0 ? 'Trust gained' : 'Trust lost')
    page(
      photo,
      'stDebrief',
      eyebrow(m.title + '    /    Race result') +
        title(!a.pos ? 'Retired' : a.success ? 'Target met' : 'Target missed') +
        '<div class="stTarget"><small>' +
        details.join('  ·  ') +
        '</small><strong>' +
        m.goal +
        '</strong></div>' +
        numbers([
          [rank(a.pos), 'You'],
          ['+' + a.earned, 'Points'],
          [rank(a.mate), 'Nico'],
          [rank(a.rival), 'Park'],
        ]) +
        row(
          main('Accept result', () => {
            save(lockResult(s))
            if (current()) hub()
            else scene(0, true)
          }),
          nav('Retry race', () => {
            save({ ...s, pending: null })
            brief()
          }),
        ),
      { extras: nav('Replay debrief', debrief) + nav('New story', reset) },
    )
  }
  function complete() {
    const end = ending(s)
    page(
      end.photo,
      'stComplete',
      eyebrow('Season complete   /   ' + rank(progress(s).player.rank)) +
        title(end.title) +
        text(end.lines.at(-1)[1]) +
        status() +
        row(
          main('Season record', record),
          nav('Replay ending', () => scene(0, true)),
        ),
      { extras: nav('New story', reset) + nav('Main menu', leave) },
    )
  }
  function record() {
    const p = progress(s)
    const table = (label, rows) =>
      '<div class="stList"><small>' +
      label +
      '</small>' +
      rows.join('') +
      '</div>'
    const standings = table(
      'Driver standings',
      p.sorted.map(
        (c) =>
          '<div class="' +
          (c.id === pilot ? 'you' : c.id === nico ? 'mate' : '') +
          '"><b>' +
          two(c.rank) +
          '</b><span>' +
          c.name +
          '</span><strong>' +
          c.points +
          '</strong></div>',
      ),
    )
    const history = table(
      'Chapters',
      events.map((e, i) => {
        const a = p.races[i]
        if (a) {
          const prior = {
            ...s,
            rounds: s.rounds.slice(0, i),
            pending: null,
            pick: null,
            grid: null,
          }
          return button(
            '<b>' +
              two(i + 1) +
              '</b><span>' +
              e.title +
              '  ▷<small>' +
              e.choices[a.pick][0] +
              ' · ' +
              (a.success ? 'Met' : 'Missed') +
              '</small></span><strong>' +
              rank(a.pos) +
              '</strong>',
            () => cinema.play(prior, 'scene', record, record),
            'stRewatch',
            'aria-label="Replay ' + e.title + '"',
          )
        }
        return (
          '<div class="' +
          (i === s.rounds.length ? 'mate' : '') +
          '"><b>' +
          two(i + 1) +
          '</b><span>' +
          (i <= s.rounds.length ? e.title : 'Locked') +
          (a
            ? '<small>' +
              e.choices[a.pick][0] +
              ' · ' +
              (a.success ? 'Met' : 'Missed') +
              '</small>'
            : '') +
          '</span><strong>' +
          (a ? rank(a.pos) : '—') +
          '</strong></div>'
        )
      }),
    )
    page(
      'flag',
      'stRecord',
      eyebrow('The Second Seat   /   ' + p.wins + ' wins') +
        title('Season record') +
        '<div class="stTables">' +
        standings +
        history +
        '</div>' +
        row(main('Back', resume)),
      { exit: resume, extras: nav('New story', reset) },
    )
  }
  function reset() {
    page(
      'duel',
      'stReset',
      eyebrow(book) +
        title('Start over?') +
        text(
          'This will erase your story choices, race results and contract. Your championship and quick races are separate.',
        ) +
        row(
          main('Keep my save', resume),
          nav('Erase story', () => {
            try {
              localStorage.removeItem(key)
              sessionStorage.removeItem(key)
            } catch {}
            s = null
            warning = ''
            label()
            intro()
          }),
        ),
      { exit: resume },
    )
  }
  function resume() {
    if (!s) return intro()
    if (s.pending)
      return navigator.userActivation?.hasBeenActive === false
        ? results()
        : debrief()
    if (!current()) return complete()
    if (s.pick !== null) return prepare()
    hub()
  }
  function move(direction) {
    const all = [...root.querySelectorAll('button')]
    const pos = all.indexOf(document.activeElement)
    all[(pos + all.length + direction) % all.length].focus()
  }
  function keydown(e) {
    if (cinema.active()) return cinema.keydown(e)
    if (e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Escape') back()
    if (e.code === 'KeyM') $('.sound').click()
    if (e.code === 'Tab') move(e.shiftKey ? -1 : 1)
    if (e.code.startsWith('Arrow'))
      move(['ArrowLeft', 'ArrowUp'].includes(e.code) ? -1 : 1)
    if (
      ['Space', 'Enter', 'NumpadEnter'].includes(e.code) &&
      root.contains(document.activeElement)
    )
      document.activeElement.click()
  }
  function pad({ move: step, edge }) {
    if (cinema.active()) return cinema.pad({ move: step, edge })
    if (edge(1)) back()
    else if (edge(0) && root.contains(document.activeElement))
      document.activeElement.click()
    else if (step) move(Math.sign(step))
  }
  return {
    resume,
    visible,
    pad,
    keydown,
    qualified(grid) {
      save({ ...s, grid: grid.map((c) => c.id) })
      return mission(s)
    },
    finish(r) {
      const row = outcome(s, r)
      if (row) save({ ...s, pending: row })
      return !!row
    },
  }
}
