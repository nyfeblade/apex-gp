import { circuitNames } from './course-data.js'
import { route } from './circuits.js'
import { entryList } from './race.js'
import { colors, names, numbers, short } from './livery.js'
import { gridCode } from './grid.js'

const schedule = [1, 3, 2, 4, 0, 5]
const conditions = [0, 1, 2, 0, 1, 0]
const weatherNames = ['Clear', 'Sunset', 'Rain', 'Showers']
// Keep existing first-season forecasts. Returning teams at the coast
// have a live crossover from slicks to grooved tyres and back.
const forecast = (s, i) => (i === 2 && s.history?.length ? 3 : conditions[i])
const points = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
const distances = [3, 5, 12]
const levels = ['Club', 'Pro', 'Elite']
const driver = 7
const storeKey =
  'apex-gp-championship-v1-' + (short[0] === 'VEL' ? 'original' : 'team')
const recorded = new WeakSet()
const openingTarget = 36
const seasonLength = schedule.length
const rating = (n) => Math.min(100, Math.max(0, Math.round(n)))
function validResult(r) {
  return (
    r &&
    Array.isArray(r.grid) &&
    gridCode(r.grid) &&
    Array.isArray(r.finish) &&
    gridCode(r.finish) &&
    Number.isInteger(r.out) &&
    r.out >= 0 &&
    r.out < 4096 &&
    (r.contacts === undefined ||
      (Array.isArray(r.contacts) &&
        r.contacts.length === 12 &&
        r.contacts.every((n) => Number.isInteger(n) && n >= 0 && n <= 100)))
  )
}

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
    s.rounds.every(validResult) &&
    (s.history === undefined ||
      (Array.isArray(s.history) &&
        s.history.every(
          (h) =>
            h &&
            Number.isInteger(h.paint) &&
            names[h.paint] &&
            Array.isArray(h.rounds) &&
            h.rounds.length === seasonLength &&
            h.rounds.every(validResult),
        )))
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
    weather: forecast(s, index),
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
  // Only store per-car contact counts. A rail scrape, door-to-door rub
  // or simulated incident after classification cannot create a rivalry.
  const contacts = Array(12).fill(0)
  for (const hit of r.incidents ?? []) {
    if (!hit.wall && hit.force >= 2 && hit.ids?.includes(driver)) {
      const other = hit.ids.find((id) => id !== driver)
      if (Number.isInteger(other) && other >= 0 && other < 12)
        contacts[other] = Math.min(100, contacts[other] + 1)
    }
  }
  const round = {
    grid: pending.grid,
    finish: result.map((c) => c.id),
    out,
    snapshot,
    contacts,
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

// Derive the career from committed races. A reload, a standings visit or
// reopening a qualifying result can never award the same points twice.
function profile(s) {
  const past = s.history ?? []
  let reputation = 45
  const trust = names.map(() => 50)
  const tension = Array(12).fill(0)
  const history = []
  let contract = names.map(() => openingTarget)
  let latest
  for (const season of [...past, s]) {
    const { paint, rounds } = season
    const roster = entryList(paint)
    const mate = roster.findIndex((e, i) => i !== driver && e[3] === paint)
    const rivals = roster
      .map((_, id) => id)
      .filter((id) => id !== driver && id !== mate)
    // Grid IDs move with the player at a constructor change. Ratings
    // follow a driver by their constructor and car number instead.
    const seat = roster.map(
      ([, , num, team]) => 2 * team + numbers[team].indexOf(num),
    )
    const board = standings(season)
    let change = 0,
      contacts = 0,
      poles = 0,
      shared = 0
    for (const round of [
      ...rounds,
      ...(season.grid ? [{ grid: season.grid }] : []),
    ]) {
      const grid = round.grid.indexOf(driver)
      const front = grid === 0 ? 3 : grid <= 2 ? 2 : grid <= 5 ? 1 : 0
      const was = reputation
      if (grid === 0) poles++
      reputation = rating(reputation + front)
      // In qualifying there is no finishing order yet. Grid neighbours
      // carry into the race as drivers worth watching.
      for (const id of rivals) {
        const key = seat[id]
        const gap = Math.abs(grid - round.grid.indexOf(id))
        const encounter = round.contacts?.[id] ?? 0
        const classified =
          round.finish && !(round.out & ((1 << driver) | (1 << id)))
        const split = classified
          ? Math.abs(round.finish.indexOf(driver) - round.finish.indexOf(id))
          : 12
        tension[key] = rating(
          tension[key] * 0.89 +
            Math.max(0, 4 - gap) * 2 +
            Math.max(0, 4 - split) * 4 +
            Math.min(2, encounter) * 22,
        )
      }
      if (round.finish) {
        const position = round.finish.indexOf(driver)
        const dnf = !!(round.out & (1 << driver))
        const scoredTogether =
          !dnf &&
          position < 10 &&
          round.finish.indexOf(mate) < 10 &&
          !(round.out & (1 << mate))
        if (scoredTogether) shared++
        const clash = round.contacts?.[mate] ?? 0
        contacts = round.contacts?.reduce((sum, n) => sum + n, 0) ?? 0
        // Traffic incidents measure exposure, never assign blame.
        trust[paint] = rating(
          trust[paint] +
            (clash
              ? -Math.min(22, clash * 12)
              : scoredTogether
                ? 6
                : dnf
                  ? -2
                  : 1),
        )
        const gain = dnf
          ? -5
          : [9, 7, 6, 5, 4, 3, 2, 1, 0, -1, -2, -3][position]
        const recovery = !dnf && grid - position >= 3 ? 2 : 0
        reputation = rating(
          reputation + gain + recovery + (contacts === 0 && !dnf ? 1 : 0),
        )
      }
      change = reputation - was
    }
    const opponent = rivals.sort(
      (a, b) => tension[seat[b]] - tension[seat[a]],
    )[0]
    const { points, wins, rank } = board.player
    const target = contract[paint]
    const complete = rounds.length === seasonLength
    const met = points >= target
    if (complete) {
      const adjustment = met ? 5 : -3
      const after = rating(reputation + adjustment)
      change += after - reputation
      reputation = after
      trust[paint] = rating(trust[paint] + (met ? 7 : -4))
    }
    if (season !== s) {
      history.push({
        season: history.length + 1,
        team: paint,
        rank,
        points,
        wins,
        target,
      })
      // A team that finished higher asks more of its next driver.
      contract = names.map(
        (_, i) => 84 - board.teams.find((t) => t.id === i).rank * 12,
      )
      for (let i = 0; i < tension.length; i++)
        tension[i] = Math.round(tension[i] * 0.6)
      continue
    }
    const offers = []
    const fallback = board.teams
      .slice()
      .reverse()
      .find((team) => team.id !== paint).id
    const terms = board.teams.map((team) => {
      const renewal = team.id === paint
      const reference = Math.round((trust[team.id] - 50) / 6)
      const required =
        team.id === fallback
          ? 0
          : Math.max(15, 94 - 11 * team.rank - (met ? 6 : 0) - reference)
      const eligible = renewal ? met : reputation >= required
      if (complete && eligible) offers.push(team.id)
      return {
        team: team.id,
        required,
        target: 84 - 12 * team.rank,
        renewal,
        eligible,
      }
    })
    latest = {
      season: past.length + 1,
      reputation,
      change,
      team: paint,
      teamName: names[paint],
      teammate: roster[mate][0],
      relationship: trust[paint],
      shared,
      rival: roster[opponent][0],
      rivalry: tension[seat[opponent]],
      contacts,
      target,
      points,
      wins,
      poles,
      met,
      offers,
      terms,
      history,
    }
  }
  return latest
}
export function careerProfile() {
  const s = read()
  return s ? profile(s) : null
}
export function acceptOffer(paint) {
  const current = read()
  if (!current || !profile(current).offers.includes(paint)) return false
  const { laps, difficulty, rounds } = current
  const next = {
    paint,
    laps,
    difficulty,
    seed: Math.floor(Math.random() * 65535),
    rounds: [],
    history: [...(current.history ?? []), { paint: current.paint, rounds }],
  }
  return validSeason(next) && store(next)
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
  caption.append(
    node(
      'small',
      '',
      mode === 'new'
        ? line
        : 'Season ' + two((s.history?.length ?? 0) + 1) + '   /   ' + line,
    ),
  )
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
      node('em', 'weather' + forecast(s, j), weatherNames[forecast(s, j)]),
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

function contractBanner(cont, p, mode) {
  const band = node('section', 'tourContract')
  band.setAttribute('aria-label', 'Career progress')
  const target = node('div')
  const goal =
    mode === 'new'
      ? 'First contract'
      : p.met
        ? 'Target met'
        : mode === 'done'
          ? 'Target missed'
          : 'Season target'
  const title = node('div', 'contractTitle')
  title.append(
    node('small', '', goal),
    node('b', '', p.points + ' / ' + p.target + ' pts'),
  )
  const meter = node('div', 'contractMeter')
  const fill = node('i')
  fill.style.width = Math.min(100, (100 * p.points) / p.target) + '%'
  meter.append(fill)
  target.append(title, meter)
  const badge = node('div', 'contractRep')
  const sign = p.change > 0 ? '+' : ''
  badge.append(node('small', '', 'Reputation'), node('b', '', p.reputation))
  if (p.change)
    badge.append(node('span', p.change < 0 ? 'loss' : '', sign + p.change))
  band.append(target, badge)
  cont.append(band)
}

function careerView(p, session) {
  const panel = node('section', 'careerSheet')
  const pair = node('div', 'careerPair')
  for (const [label, name, value, note] of [
    ['Teammate', p.teammate, p.relationship, 'Trust'],
    ['Rival', p.rival, p.rivalry, 'Rivalry'],
  ]) {
    const box = node('div')
    const caption = node('div')
    caption.append(
      node('small', '', label),
      node('span', '', note + ' ' + value),
    )
    box.append(caption, node('b', '', name))
    pair.append(box)
  }
  const complete = session.rounds.length === seasonLength
  panel.append(pair)
  const outcome = p.met
    ? 'Renewal secured.'
    : complete
      ? 'Your contract has expired.'
      : 'Earn ' + (p.target - p.points) + ' more points to secure a renewal.'
  panel.append(
    node(
      'p',
      'tourNote',
      outcome +
        ' Strong qualifying, clean finishes and places gained raise your reputation.',
    ),
  )
  const relation = session.rounds.length
    ? (p.contacts
        ? 'Last race  ·  ' +
          p.contacts +
          (p.contacts === 1 ? ' contact' : ' contacts')
        : 'Last race  ·  No car contact') +
      '   /   ' +
      p.shared +
      (p.shared === 1 ? ' double points finish' : ' double points finishes')
    : 'Double points build trust and help you rejoin a former team. Close grids, tight finishes and contact build rivalries.'
  panel.append(node('p', 'tourNote', relation))
  const teams = node('table', 'tourBoard contractTerms')
  const columns = teams.createTHead().insertRow()
  for (const label of ['Next season', 'Requirement', 'Target'])
    columns.append(node('th', '', label))
  const body = teams.createTBody()
  for (const t of p.terms) {
    const row = body.insertRow()
    row.style.setProperty('--teamInk', colors[t.team])
    if (t.eligible && complete) row.classList.add('currentEntry')
    row.insertCell().textContent = names[t.team]
    row.insertCell().textContent =
      t.eligible && complete
        ? 'Offered'
        : t.renewal
          ? p.target + ' pts'
          : t.required
            ? 'Rep ' + t.required
            : 'Open'
    row.insertCell().textContent = t.target + ' pts'
  }
  if (session.rounds.length) panel.append(teams)
  if (!complete)
    panel.append(
      node(
        'p',
        'tourNote',
        session.rounds.length
          ? 'Projections follow the team standings. Final offers arrive after round six.'
          : 'Contract projections open after your first race.',
      ),
    )
  if (p.history.length) {
    const past = node('table', 'tourBoard contractTerms')
    const head = past.createTHead().insertRow()
    for (const label of ['Past seasons', 'Rank', 'Wins', 'Points'])
      head.append(node('th', '', label))
    const body = past.createTBody()
    for (const h of p.history.slice().reverse()) {
      const row = body.insertRow()
      row.style.setProperty('--teamInk', colors[h.team])
      for (const text of [
        'S' + h.season + '  ·  ' + names[h.team],
        'P' + h.rank,
        h.wins,
        h.points + ' / ' + h.target,
      ])
        row.insertCell().textContent = text
    }
    panel.append(past)
  }
  return panel
}
function offers(cont, p, sign) {
  const label = node(
    'div',
    'tourStatus',
    'Season ' + (p.season + 1) + '   /   Select a contract',
  )
  cont.append(label)
  // Keep the selector and action at the top level for controller navigation.
  const selected = node('div', 'offerName')
  const choose = (i) => {
    const id = p.offers[i]
    const t = p.terms.find((t) => t.team === id)
    selected.style.setProperty('--teamInk', colors[id])
    selected.replaceChildren(
      node('b', '', names[id]),
      node('span', '', t.target + ' pts  ·  6 rounds'),
    )
    signed.firstChild.firstChild.nodeValue =
      (id === p.team ? 'Renew with ' : 'Sign with ') + short[id]
    signed.onclick = () => sign(id)
  }
  toggle(
    cont,
    'Contract offers',
    p.offers.map((t) => short[t]),
    0,
    choose,
    true,
  )
  cont.lastChild.classList.add('offerPicker')
  cont.append(selected)
  const signed = action(cont, 'Sign', () => {}, true)
  choose(0)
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
  const career = profile(session)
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
    contractBanner(cont, career, mode)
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
      'Qualify over one lap and make one stop per race. Earn ' +
        career.target +
        ' points for a renewal. After six rounds, use your reputation to sign with another team.',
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
    contractBanner(cont, career, mode)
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
      offers(cont, career, (id) => {
        if (!acceptOffer(id)) return error()
        if (api.refresh) api.refresh()
        else seasonScreen(cont, options, api)
        cont.closest('article').scrollTop = 0
      })
    }
    const view = node('div', 'tourView')
    toggle(
      cont,
      'Standings',
      ['Drivers', 'Teams', 'Rounds', 'Career'],
      3,
      (i) =>
        view.replaceChildren(
          i === 3
            ? careerView(career, session)
            : standingsTable(season, stats, i),
        ),
      true,
    )
    view.append(careerView(career, session))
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
    career.season > 1 ? 'Reset career' : 'Reset championship',
    () => {
      const ask = hint(
        'Delete this career, including every saved season?',
        true,
      )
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
