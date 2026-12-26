// Story state is data only. Never serialize the live simulation, DOM or media.
import { gridCode } from './grid.js'
import { circuitNames } from './course-data.js'

export const key = 'apex-gp-second-seat-v1'
export const cast = [
  'Inez Park',
  'Leo Hsu',
  'Erin Bell',
  'Teo Varga',
  'Ben Shore',
  'Nico Reyes',
  'Liv Kern',
  'You',
  'Ari Cole',
  'Jon Pace',
  'Pia Moss',
  'Sam North',
]
export const pilot = 7,
  nico = 5,
  park = 0
export const weather = ['Clear', 'Sunset', 'Rain']
export const points = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
export const levels = ['Club', 'Pro', 'Elite']
export const tires = ['Soft', 'Medium', 'Hard']
export const two = (n) => String(n).padStart(2, '0')
export const events = [
  // Both lines are playable contracts. Each sets a tyre allocation, a goal
  // and a relationship consequence. Fixed grids are independent of car ID.
  {
    title: 'The call',
    layout: 0,
    weather: 1,
    laps: [1, 3],
    slot: 10,
    photo: 'cover',
    location: 'Veloce garage · 06:12',
    choices: [
      ['Bring it home', 'Top 10 without contact', 1, 1, 'clean', 10],
      ['Go after points', 'Finish in the top 7', 0, 0, 'top', 7],
    ],
  },
  {
    title: 'Two red cars',
    layout: 1,
    weather: 0,
    laps: [2, 3],
    slot: 8,
    photo: 'duel',
    location: 'Tire bay · Race morning',
    choices: [
      ['Give Nico the softs', 'Finish in the top 8', 1, 1, 'top', 8],
      ['Keep the fresh set', 'Beat Nico to the flag', 0, -1, 'beat', nico],
    ],
  },
  {
    title: 'Static',
    layout: 2,
    weather: 2,
    laps: [2, 3],
    slot: 7,
    photo: 'rain',
    location: 'Coast · Weather delay',
    choices: [
      ['Leave a margin', 'Finish without contact', 1, 1, 'clean', 12],
      ['Answer Park on track', 'Finish ahead of Park', 0, 0, 'beat', park],
    ],
  },
  {
    title: 'The recording',
    layout: 3,
    weather: 1,
    laps: [2, 4],
    quali: true,
    photo: 'duel',
    location: 'Mistral · Media pen',
    choices: [
      ['Play the full tape', 'Finish in the top 6', 1, 2, 'top', 6],
      ['Keep it between us', 'Start and finish in the top 5', 0, -2, 'grid', 5],
    ],
  },
  {
    title: 'One pit box',
    layout: 4,
    weather: 0,
    laps: [3, 5],
    slot: 6,
    photo: 'pit',
    location: 'Summit · Strategy room',
    stop: true,
    choices: [
      ['Give Nico first call', 'Stop late and finish top 8', 1, 1, 'pit', 8],
      ['Take the undercut', 'Stop on lap 1 and finish top 5', 0, -1, 'pit', 5],
    ],
  },
  {
    title: 'The short list',
    layout: 0,
    weather: 0,
    laps: [1, 3],
    slot: 9,
    photo: 'duel',
    location: 'Sprint · A call from Vertex',
    choices: [
      ['Stay with Veloce', 'Gain at least 3 places', 1, 1, 'gain', 3],
      ['Take the meeting', 'Beat Park on her home track', 0, 0, 'beat', park],
    ],
  },
  {
    title: 'Hold position',
    layout: 1,
    weather: 2,
    laps: [3, 5],
    slot: 5,
    photo: 'rain',
    location: 'Grand Prix · Pit wall',
    choices: [
      [
        'Give him the place',
        'Finish behind Nico in the points',
        1,
        2,
        'yield',
        10,
      ],
      ['Race him clean', 'Beat Nico without contact', 0, -1, 'duel', nico],
    ],
  },
  {
    title: 'The last corner',
    layout: 5,
    weather: 1,
    laps: [3, 5],
    quali: true,
    photo: 'flag',
    location: 'Harbour · Contract day',
    choices: [
      [
        'Bring the team home',
        'Both Veloce cars in the points',
        1,
        1,
        'pair',
        10,
      ],
      ['Go for the win', 'Win at Harbour', 0, 0, 'top', 1],
    ],
  },
]
export function newStory(
  difficulty = 1,
  distance = 0,
  origin = 1,
  seed = Math.floor(Math.random() * 65535),
) {
  return {
    version: 1,
    seed,
    origin,
    difficulty,
    distance,
    rounds: [],
    pick: null,
    grid: null,
    pending: null,
  }
}
export function standings(rounds) {
  const board = cast.map((name, id) => ({
    id,
    name,
    points: 0,
    finishes: Array(12).fill(0),
  }))
  for (const r of rounds)
    r.order.forEach((id, i) => {
      if (r.out & (1 << id)) return
      board[id].points += points[i] || 0
      board[id].finishes[i]++
    })
  const compare = (a, b) => {
    if (a.points !== b.points) return b.points - a.points
    for (let i = 0; i < 12; i++)
      if (a.finishes[i] !== b.finishes[i]) return b.finishes[i] - a.finishes[i]
    return 0
  }
  const sorted = board.slice().sort(compare)
  sorted.forEach(
    (c, i) =>
      (c.rank = i && !compare(c, sorted[i - 1]) ? sorted[i - 1].rank : i + 1),
  )
  return { sorted, player: board[pilot], mate: board[nico], rival: board[park] }
}
function lineUp(slot, chapter) {
  const order = [0, 1, 2, 3, 4, 6, 8, 9, 10, 11]
  // Nico starts in clear view of the player for the team-order weekend.
  order.splice(chapter === 6 ? 3 : Math.max(1, slot - 4), 0, nico)
  order.splice(slot - 1, 0, pilot)
  return order
}
export function mission(s, pick = s.pick) {
  const index = s.rounds.length,
    event = events[index]
  if (!event || pick == null) return null
  const [label, goal, compound, bond, kind, value] = event.choices[pick]
  const laps = event.laps[s.distance]
  const stopLap = event.stop ? (pick === 0 ? laps - 1 : 1) : 0
  const grid = event.quali ? s.grid : lineUp(event.slot, index)
  return {
    ...event,
    index,
    pick,
    label,
    goal: stopLap ? 'Pit on lap ' + stopLap + ' · Finish top ' + value : goal,
    track: circuitNames[event.layout],
    laps,
    grid,
    compound,
    bond,
    kind,
    value,
    stopLap,
    difficulty: s.difficulty,
    seed: 1 + ((s.seed + index * 7613) % 65535),
    slot: grid ? grid.indexOf(pilot) + 1 : 0,
  }
}
// Retirements never count as wins over a classified teammate.
export function objective(m, result) {
  if (!result.pos) return false
  const { pos, mate, rival, contact, pitLap, grid } = result
  switch (m.kind) {
    case 'clean':
      return !contact && pos <= m.value
    case 'beat':
      return pos < ((m.value === nico ? mate : rival) || 13)
    case 'duel':
      return !contact && pos < (mate || 13)
    case 'pair':
      return !!mate && mate <= 10 && pos <= 10
    case 'yield':
      return !!mate && pos > mate && pos <= 10
    case 'pit':
      return pitLap === m.stopLap && pos <= m.value
    case 'grid':
      return grid <= m.value && pos <= m.value
    case 'gain':
      return grid - pos >= m.value
    default:
      return pos <= m.value
  }
}
function place(r, id) {
  return r.out & (1 << id) ? 0 : r.order.indexOf(id) + 1
}
export function evaluate(s, row) {
  const m = mission(s, row.pick)
  const result = {
    ...row,
    pos: place(row, pilot),
    mate: place(row, nico),
    rival: place(row, park),
  }
  const success = objective(m, result)
  // Breaking the only explicit team order carries a cost.
  const bond = m.kind === 'yield' && !success ? -1 : m.bond
  return { ...result, earned: points[result.pos - 1] || 0, success, bond }
}
export function outcome(s, r) {
  const m = mission(s)
  if (
    !m ||
    !m.grid ||
    s.pending ||
    !r.finished ||
    r.solo ||
    r.player.id !== pilot ||
    r.laps !== m.laps ||
    (!r.player.finish && !r.player.retired)
  )
    return null
  const field = r.player.retired ? r.order : r.finishTable()
  const row = {
    pick: s.pick,
    order: field.map((c) => c.id),
    out: field.reduce(
      (n, c) => (c.retired || c.timedOut ? n | (1 << c.id) : n),
      0,
    ),
    contact: +!!r.player.strikes,
    pitLap: r.player.stops ? r.firstBoxLap || 0 : 0,
    grid: m.slot,
    stops: r.player.stops || 0,
  }
  return gridCode(row.order) ? row : null
}
export function lockResult(s) {
  if (!s.pending) return s
  return {
    ...s,
    rounds: [...s.rounds, s.pending],
    grid: null,
    pick: null,
    pending: null,
  }
}
export function progress(s) {
  const races = s.rounds.map((r, i) =>
    evaluate({ ...s, rounds: s.rounds.slice(0, i) }, r),
  )
  const table = standings(s.rounds)
  const bond = races.reduce((n, r) => n + r.bond, 0)
  const goals = races.filter((r) => r.success).length
  const wins = table.player.finishes[0]
  const relationship =
    bond >= 5 ? 'Allies' : bond >= 2 ? 'Trust' : bond >= 0 ? 'Uneasy' : 'Rivals'
  return { ...table, races, bond, goals, wins, relationship }
}
export function ending(s) {
  const { races, player, mate, bond, goals } = progress(s)
  if (races.length !== events.length) return null
  const champion = player.rank === 1 && player.points > 0
  const offered = races[5].pick === 1 && races[5].success
  const loyal = bond >= 4 && races[6].success && races[6].pick === 0
  const hired =
    player.rank < mate.rank || (player.rank === mate.rank && goals >= 4)
  if (champion)
    return {
      id: 'champion',
      title: 'Car number one',
      photo: 'flag',
      lines: [
        [
          'Mara',
          'The timing screen just went official. ' +
            player.points +
            ' points. You’re champion. I’m writing that on the door of the simulator.',
        ],
        [
          'Nico',
          bond > 1
            ? 'I’ve got your first helmet here. Don’t put the trophy down until we’ve taken the photo.'
            : 'I had a speech prepared if you lost. I guess I owe you a drink instead.',
        ],
        [
          'Veloce',
          offered
            ? 'Vertex made an offer. You sent back a picture of the new number on your Veloce.'
            : 'Veloce announces its lead driver. The rookie who answered the phone at six in the morning.',
        ],
      ],
    }
  if (offered)
    return {
      id: 'vertex',
      title: 'Across the lane',
      photo: 'duel',
      lines: [
        [
          'Mara',
          'Vertex kept their word. You’ll be driving beside Park. Nico gets to stay here.',
        ],
        [
          'Nico',
          'I spent all year trying to get a garage to myself. Now I need a longer cable for the kettle.',
        ],
        [
          'Next spring',
          'Two garages. Two contracts. On the first practice lap you find a red car waiting for you at pit exit.',
        ],
      ],
    }
  if (loyal)
    return {
      id: 'pair',
      title: 'Two signatures',
      photo: 'duel',
      lines: [
        [
          'Nico',
          'I remember the lap you held station. I told my manager we were a package the minute I got out.',
        ],
        [
          'Mara',
          'The incoming driver took a buyout. You’ve both got a year. Don’t make me do that negotiation twice.',
        ],
        [
          'Next spring',
          'A new clause in both Veloce contracts. Any position borrowed on track must be returned.',
        ],
      ],
    }
  if (hired)
    return {
      id: 'contract',
      title: 'The first seat',
      photo: 'cover',
      lines: [
        [
          'Mara',
          player.rank === mate.rank
            ? 'Level with Nico on countback. The board broke the tie on your objectives. You got the seat.'
            : 'You finished ahead of Nico on the table. The contract is yours. He’s already cleared his locker.',
        ],
        [
          'Nico',
          bond > 1
            ? 'Check the inside pocket of your bag. My Harbour gloves. You still owe me a race in them.'
            : 'Leave the tape in the drawer. This time you beat me fair and square.',
        ],
        [
          'Next spring',
          'Your first day as a full-time driver. A new reserve has spent all night in the simulator. You bring them a coffee.',
        ],
      ],
    }
  return {
    id: 'reserve',
    title: 'On standby',
    photo: 'pit',
    lines: [
      [
        'Mara',
        'Nico keeps the seat. They want you back in the simulator on Monday. I told them to ask you themselves.',
      ],
      [
        'Nico',
        bond > 1
          ? 'I sent your wet laps to three teams. Pick up if you get a call from an unknown number.'
          : 'You made me work for it. I wish I’d said that when we were still kids.',
      ],
      [
        '06:12 · Monday',
        'You’re halfway through your first run when the phone lights up. This time you let it ring twice.',
      ],
    ],
  }
}
export function validStory(s) {
  const int = (n, hi) => Number.isInteger(n) && n >= 0 && n <= hi
  const order = (a) => Array.isArray(a) && !!gridCode(a)
  if (
    !s ||
    s.version !== 1 ||
    !int(s.seed, 65535) ||
    !int(s.origin, 5) ||
    !int(s.distance, 1) ||
    !int(s.difficulty, 2) ||
    !Array.isArray(s.rounds) ||
    s.rounds.length > 8
  )
    return false
  const valid = (r, i) =>
    r &&
    int(r.pick, 1) &&
    order(r.order) &&
    int(r.out, 4095) &&
    int(r.contact, 1) &&
    int(r.pitLap, events[i].laps[s.distance]) &&
    int(r.grid, 12) &&
    r.grid > 0 &&
    int(r.stops, 20) &&
    (r.stops > 0 || !r.pitLap) &&
    (events[i].quali || r.grid === events[i].slot)
  if (!s.rounds.every(valid)) return false
  const current = events[s.rounds.length]
  if (s.pick === null) return s.grid === null && s.pending === null
  if (
    !current ||
    !int(s.pick, 1) ||
    (s.grid !== null && (!current.quali || !order(s.grid)))
  )
    return false
  return (
    s.pending === null ||
    !!(
      valid(s.pending, s.rounds.length) &&
      s.pending.pick === s.pick &&
      s.pending.grid === mission(s).slot
    )
  )
}
