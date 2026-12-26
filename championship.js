import { circuitNames } from './course-data.js'
import { route } from './circuits.js'
import { entryList } from './race.js'
import { colors, names, numbers, short } from './originals.js'
import { gridCode } from './grid.js'

const schedule = [1, 3, 2, 4, 0, 5]
const conditions = [0, 1, 2, 0, 1, 0]
const weatherNames = ['Clear', 'Sunset', 'Rain']
const points = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
const distances = [3, 5, 12]
const levels = ['Club', 'Pro', 'Elite']
const driver = 7
const storeKey =
  'apex-gp-championship-v1-' + (short[0] === 'VEL' ? 'original' : 'team')
const recorded = new WeakSet()

// Only store the source results, never the computed leaderboard. Each round
// records both teammates under the roster selected on the first visit.
function validSeason(s) {
  return (
    s &&
    Number.isInteger(s.seed) &&
    Number.isInteger(s.paint) &&
    !!names[s.paint] &&
    distances.includes(s.laps) &&
    Number.isInteger(s.difficulty) &&
    !!levels[s.difficulty] &&
    (!s.grid || (Array.isArray(s.grid) && gridCode(s.grid))) &&
    Array.isArray(s.rounds) &&
    s.rounds.length <= schedule.length &&
    s.rounds.every(
      (r) =>
        r &&
        Array.isArray(r.grid) &&
        gridCode(r.grid) &&
        Array.isArray(r.finish) &&
        gridCode(r.finish) &&
        Number.isInteger(r.out),
    )
  )
}

// The browser may disallow persistent storage. Keep the session fallback
// explicit in the interface, as file:// storage policies vary by browser.
function storage() {
  for (const kind of ['localStorage', 'sessionStorage']) {
    try {
      const db = globalThis[kind]
      db.setItem(storeKey + '-check', '1')
      db.removeItem(storeKey + '-check')
      return { db, kind }
    } catch {}
  }
  return { kind: 'memory' }
}
let backing
let memory = null
function read() {
  backing ??= storage()
  if (!backing.db) return memory
  try {
    const parsed = JSON.parse(backing.db.getItem(storeKey))
    return validSeason(parsed) ? parsed : null
  } catch {
    return null
  }
}
function store(value) {
  backing ??= storage()
  if (backing.db) {
    try {
      if (value) backing.db.setItem(storeKey, JSON.stringify(value))
      else backing.db.removeItem(storeKey)
      return true
    } catch {
      return false
    }
  }
  memory = value
  return true
}
function roundOf(s) {
  const index = s?.rounds.length
  if (!s || index >= schedule.length) return null
  return {
    round: index + 1,
    layout: schedule[index],
    weather: conditions[index],
    paint: s.paint,
    laps: s.laps,
    difficulty: s.difficulty,
    seed: 1 + ((s.seed + index * 8741) % 65535),
    ...(s.grid ? { grid: [...s.grid] } : {}),
  }
}
export function seasonRound() {
  return roundOf(read())
}
export function startSeason(paint, laps, difficulty) {
  if (read()) return false
  const state = {
    paint,
    laps,
    difficulty,
    seed: Math.floor(Math.random() * 65535),
    rounds: [],
  }
  return validSeason(state) && store(state)
}
export function saveGrid(grid) {
  const s = read()
  if (!roundOf(s) || !Array.isArray(grid)) return false
  const ids = grid.map((item) => (typeof item === 'number' ? item : item?.id))
  if (!gridCode(ids)) return false
  return store({ ...s, grid: ids })
}
export function saveRound(r) {
  if (!r?.finished || r.solo || recorded.has(r)) return false
  const s = read()
  const pending = roundOf(s)
  if (
    !pending?.grid ||
    r.player?.id !== driver ||
    r.player.team !== pending.paint ||
    r.laps !== pending.laps ||
    (!r.player.finish && !r.player.retired)
  )
    return false
  // A retirement freezes the running order at the incident. Otherwise allow
  // every remaining rival to take the flag, including lapped competitors.
  const snapshot = !!r.player.retired
  const result = snapshot ? r.order : (r.finishTable?.() ?? r.order)
  if (!Array.isArray(result) || !gridCode(result.map((c) => c.id))) return false
  let out = 0
  for (const c of result) {
    if (c.retired || c.timedOut) out |= 1 << c.id
  }
  const round = {
    grid: pending.grid,
    finish: result.map((c) => c.id),
    out,
    snapshot,
  }
  if (!store({ ...s, rounds: [...s.rounds, round], grid: null })) return false
  recorded.add(r)
  return true
}

function standings(s) {
  const entries = entryList(s.paint)
  const row = (id, name, team) => ({
    id,
    name,
    team,
    points: 0,
    wins: 0,
    podiums: 0,
    results: [],
    count: Array(12).fill(0),
  })
  const drivers = entries.map(([name, , , team], id) => row(id, name, team))
  const teams = names.map((name, team) => row(team, name, team))
  for (const race of s.rounds) {
    race.finish.forEach((id, i) => {
      const c = drivers[id]
      const dnf = !!(race.out & (1 << id))
      const earned = dnf ? 0 : (points[i] ?? 0)
      const record = {
        grid: race.grid.indexOf(id) + 1,
        position: dnf ? null : i + 1,
        points: earned,
      }
      for (const item of [c, teams[c.team]]) {
        item.results.push(record)
        if (dnf) continue
        item.points += earned
        item.count[i]++
        if (!i) item.wins++
        if (i < 3) item.podiums++
      }
    })
  }
  // Count back victories, then second places and so on. Truly equal
  // records share their rank until a later result breaks the tie.
  function compare(a, b) {
    if (a.points !== b.points) return b.points - a.points
    for (let j = 0; j < 12; j++)
      if (a.count[j] !== b.count[j]) return b.count[j] - a.count[j]
    return 0
  }
  const order = (rows) => {
    rows.sort(compare)
    rows.forEach(
      (item, i) =>
        (item.rank =
          i && !compare(item, rows[i - 1]) ? rows[i - 1].rank : i + 1),
    )
    return rows
  }
  return {
    player: drivers[driver],
    constructor: teams[s.paint],
    drivers: order(drivers),
    teams: order(teams),
  }
}
export function championshipPoints() {
  const season = read()
  return season ? standings(season) : null
}

const two = (n) => String(n).padStart(2, '0')
const titleOf = (layout) => circuitNames[layout] || 'Circuit ' + two(layout + 1)
const drawings = new Map()
// The map is sampled from the same curve as the 3D circuit.
function outline(id) {
  if (drawings.has(id)) return drawings.get(id)
  if (!circuitNames[id]) return null
  const path = route(id)
  const pts = path.getPoints(190)
  const x = pts.map((p) => p.x),
    y = pts.map((p) => p.z)
  const x0 = Math.min(...x),
    y0 = Math.min(...y),
    w = Math.max(...x) - x0,
    h = Math.max(...y) - y0
  const scale = Math.min(212 / w, 116 / h)
  const plot = pts.map((p) =>
    [120 + (p.x - x0 - w / 2) * scale, 67 + (p.z - y0 - h / 2) * scale].map(
      (q) => q.toFixed(1),
    ),
  )
  const [cx, cy] = plot[0]
  const d = 'M' + plot.map((p) => p.join(' ')).join('L') + 'Z'
  const svg =
    '<svg viewBox="0 0 240 134" aria-hidden="true"><path class="trackBed" d="' +
    d +
    '"/><path class="trackLine" d="' +
    d +
    '"/><circle cx="' +
    cx +
    '" cy="' +
    cy +
    '" r="6"/></svg>'
  const map = { svg, km: (path.getLength() / 1000).toFixed(2) }
  drawings.set(id, map)
  return map
}
function node(tag, css = '', text) {
  const el = document.createElement(tag)
  if (css) el.className = css
  if (text !== undefined) el.textContent = text
  return el
}
function action(root, label, click, primary = false) {
  const button = node(
    'button',
    primary ? 'primary tourAction' : 'ghost tourSecondary',
  )
  if (primary) {
    const span = node('span', '', label)
    const arrow = node('i')
    arrow.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 6l6 6-6 6m8-12 6 6-6 6"/></svg>'
    span.append(arrow)
    button.append(span)
  } else button.textContent = label
  button.onclick = click
  root.append(button)
  return button
}
function toggle(root, label, choices, current, choose, tab = false) {
  const row = node('div', 'row tourSegment' + (tab ? ' tourTabs' : ''))
  const options = node('div', 'seg')
  options.setAttribute('aria-label', label)
  options.setAttribute('role', 'group')
  if (!tab) row.append(node('span', 'segmentTitle', label))
  row.append(options)
  function select(i) {
    for (const [n, b] of Array.from(options.children).entries()) {
      b.classList.toggle('selected', n === i)
      b.setAttribute('aria-pressed', String(n === i))
    }
  }
  choices.forEach((text, i) => {
    const b = node('button', '', text)
    b.onclick = () => {
      select(i)
      choose(i)
    }
    options.append(b)
  })
  select(current)
  root.append(row)
}
function header(root, s, board, mode) {
  const i = s.rounds.length
  const layout = schedule[i]
  const hero = node(
    'div',
    'tourBanner' + (mode === 'done' ? ' tourComplete' : ''),
  )
  hero.style.setProperty('--teamInk', colors[s.paint])
  const caption = node('div', 'tourCaption')
  const line =
    mode === 'new'
      ? 'Six rounds  /  12 drivers'
      : mode === 'done'
        ? 'Final standings'
        : 'Round ' + two(i + 1) + '  /  06'
  caption.append(node('small', '', line))
  const last = mode === 'done'
  const title = last
    ? board.player.rank === 1
      ? board.drivers[1].rank === 1
        ? 'Joint champion'
        : 'Champion'
      : 'P' + board.player.rank + ' overall'
    : titleOf(layout)
  caption.append(node('strong', '', title))
  const team = node(
    'div',
    'tourTeam',
    names[s.paint] + '  ·  #' + numbers[s.paint][0],
  )
  caption.append(team)
  hero.append(caption)
  if (!last) {
    const map = node('div', 'tourMap')
    const drawing = outline(layout)
    if (drawing) {
      map.innerHTML = drawing.svg
      map.append(node('span', '', drawing.km + ' KM'))
    }
    hero.append(map)
  } else {
    const score = node('div', 'tourScore')
    score.append(
      node('strong', '', board.player.points),
      node('small', '', 'Points'),
    )
    hero.append(score)
  }
  root.append(hero)
  const rail = node('ol', 'tourRail')
  rail.setAttribute('aria-label', 'Season calendar')
  for (const [j, track] of schedule.entries()) {
    const current = j === i,
      slot = node('li', current ? 'live' : j < i ? 'past' : '')
    const result = board?.player.results[j]
    const marker = result
      ? result.position
        ? 'P' + result.position
        : 'DNF'
      : 'R' + two(j + 1)
    slot.append(
      node('b', '', marker),
      node('span', '', titleOf(track)),
      node('em', 'weather' + conditions[j], weatherNames[conditions[j]]),
    )
    if (current) slot.setAttribute('aria-current', 'step')
    rail.append(slot)
  }
  root.append(rail)
}
function snapshot(root, s, stats) {
  const row = node('div', 'tourStats')
  const played = s.rounds.length > 0
  for (const [label, value, detail] of [
    [
      'Driver',
      played ? 'P' + stats.player.rank : '—',
      stats.player.points + ' pts',
    ],
    [
      'Team',
      played ? 'P' + stats.constructor.rank : '—',
      stats.constructor.points + ' pts',
    ],
    [
      'Wins',
      stats.player.wins,
      stats.player.podiums +
        (stats.player.podiums === 1 ? ' podium' : ' podiums'),
    ],
  ]) {
    const cell = node('div')
    cell.append(
      node('small', '', label),
      node('b', '', value),
      node('span', '', detail),
    )
    row.append(cell)
  }
  root.append(row)
}
function standingsTable(s, stats, tab) {
  const personal = tab === 2
  const table = node('table', 'tourBoard')
  const head = table.createTHead().insertRow()
  const heading = personal
    ? ['Round', 'Circuit', 'Grid', 'Finish', 'Pts']
    : ['Pos', tab === 0 ? 'Driver' : 'Constructor', 'Wins', 'Top 3', 'Pts']
  for (const title of heading) head.append(node('th', '', title))
  const body = table.createTBody()
  const add = (cells, team, them) => {
    const tr = body.insertRow()
    if (them) tr.classList.add('currentEntry')
    if (team !== null) tr.style.setProperty('--teamInk', colors[team])
    for (const item of cells) tr.insertCell().textContent = item
  }
  if (personal) {
    schedule.forEach((track, j) => {
      const result = stats.player.results[j]
      const grid =
        result?.grid ??
        (j === s.rounds.length && s.grid ? s.grid.indexOf(driver) + 1 : null)
      add(
        [
          two(j + 1),
          titleOf(track),
          grid ? 'P' + grid : '–',
          result ? (result.position ? 'P' + result.position : 'DNF') : '–',
          result?.points ?? '–',
        ],
        null,
        j === s.rounds.length,
      )
    })
    table.classList.add('tourRounds')
  } else {
    const field = tab === 0 ? stats.drivers : stats.teams
    for (const c of field) {
      const mine = c === (tab === 0 ? stats.player : stats.constructor)
      const name =
        tab === 0 && mine
          ? 'You  ·  ' + short[c.team] + ' ' + numbers[c.team][0]
          : c.name
      add(
        [s.rounds.length ? c.rank : '–', name, c.wins, c.podiums, c.points],
        c.team,
        mine,
      )
    }
  }
  return table
}

export function seasonScreen(cont, options, api) {
  cont.replaceChildren()
  const season = read()
  const session = season || {
    paint: options.paint ?? 0,
    laps: distances.includes(options.laps) ? options.laps : 3,
    difficulty: options.difficulty ?? 1,
    rounds: [],
  }
  const current = roundOf(session)
  const stats = season && standings(season)
  const mode = !season ? 'new' : current ? 'active' : 'done'
  header(cont, session, stats, mode)
  function hint(text, warning = false) {
    const p = node('p', 'tourNote' + (warning ? ' tourWarning' : ''), text)
    if (warning) p.setAttribute('role', 'alert')
    cont.append(p)
    return p
  }
  function error() {
    const note = hint(
      'Unable to save the season. Make sure browser storage is available.',
      true,
    )
    note.scrollIntoView({ block: 'nearest' })
  }
  if (backing.kind !== 'localStorage') {
    hint(
      backing.kind === 'sessionStorage'
        ? 'This season will only be saved while the tab stays open.'
        : 'Saving is unavailable. Changing circuits reloads the game and will clear your progress.',
      true,
    )
  }
  if (!season) {
    toggle(
      cont,
      'Laps per round',
      distances,
      distances.indexOf(session.laps),
      (i) => (session.laps = distances[i]),
    )
    toggle(
      cont,
      'Rivals',
      levels,
      session.difficulty,
      (i) => (session.difficulty = i),
    )
    hint(
      'Qualify over one lap and make a pit stop in each race. Your team, race length and rivals stay fixed for all six rounds.',
    )
    action(
      cont,
      'Start championship',
      () => {
        if (!startSeason(session.paint, session.laps, session.difficulty))
          return error()
        api.race()
      },
      true,
    )
  } else {
    snapshot(cont, season, stats)
    const detail = [
      session.laps + ' laps',
      levels[session.difficulty],
      '1 stop',
    ]
    if (current) {
      detail.push(
        current.grid
          ? 'Grid  P' + (current.grid.indexOf(driver) + 1)
          : 'Qualifying',
      )
      const status = node('div', 'tourStatus', detail.join('   ·   '))
      cont.append(status)
      action(
        cont,
        current.grid
          ? 'Race from P' + (current.grid.indexOf(driver) + 1)
          : 'Qualify for round ' + current.round,
        () => api.race(),
        true,
      )
    } else {
      const leaders = (rows) =>
        rows
          .filter((c) => c.rank === 1)
          .map((c) => c.name)
          .join(' & ')
      hint(
        'Drivers  ·  ' +
          leaders(stats.drivers) +
          '   /   Teams  ·  ' +
          leaders(stats.teams),
      )
    }
    const view = node('div', 'tourView')
    toggle(
      cont,
      'Standings',
      ['Drivers', 'Teams', 'Rounds'],
      0,
      (i) => view.replaceChildren(standingsTable(season, stats, i)),
      true,
    )
    view.append(standingsTable(season, stats, 0))
    cont.append(view)
    if (season.rounds.some((r) => r.snapshot))
      hint(
        'When you retire, the other drivers score in the order they were running at that moment.',
      )
  }
  hint(
    'The top ten score 25, 18, 15, 12, 10, 8, 6, 4, 2 and 1. Ties go to the most wins, then second places and so on. Both cars score for the team.',
  )
  if (backing.kind === 'localStorage')
    hint('Qualifying grids and results save automatically in this browser.')
  action(cont, 'Back', () => api.close())
  if (!season) return
  const reset = action(
    cont,
    mode === 'done' ? 'New championship' : 'Reset championship',
    () => {
      const ask = hint('Delete this championship and its saved results?', true)
      const keep = action(cont, 'Keep championship', () => {
        ask.remove()
        keep.replaceWith(reset)
        remove.remove()
        reset.focus({ preventScroll: true })
      })
      const remove = action(cont, 'Delete championship', () => {
        if (!store(null)) return error()
        if (api.refresh) api.refresh()
        else seasonScreen(cont, options, api)
        cont.closest('article').scrollTop = 0
      })
      remove.classList.add('tourDelete')
      reset.replaceWith(ask, keep)
      keep.focus({ preventScroll: true })
      remove.scrollIntoView({ block: 'nearest' })
    },
  )
  reset.classList.add('tourReset')
}
