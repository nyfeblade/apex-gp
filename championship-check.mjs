import assert from 'node:assert/strict'
import { entryList } from './race.js'
const store = new Map()
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
}
const load = (key) => import('./championship.js?visit=' + key)
let api = await load('new')
assert.equal(api.seasonRound(), null)
assert.equal(api.championshipPoints(), null)
assert(!api.startSeason(8, 5, 1))
assert(api.startSeason(3, 5, 1))
assert(!api.startSeason(1, 3, 0))
assert.deepEqual(Object.keys(api.seasonRound()).sort(), [
  'difficulty',
  'laps',
  'layout',
  'paint',
  'round',
  'seed',
  'weather',
])
const roster = entryList(3)
const ids = roster.map((_, i) => i)
const playerId = 7
const mate = roster.findIndex((row, i) => row[3] === 3 && i !== playerId)
function result(ordered = [], out = [], laps = 5) {
  const all = [...ordered, ...ids.filter((id) => !ordered.includes(id))]
  const rows = all.map((id, rank) => ({
    id,
    team: roster[id][3],
    rank: rank + 1,
    finish: out.includes(id) ? 0 : 452 + rank * 3,
    retired: +out.includes(id),
  }))
  const player = rows.find((c) => c.id === playerId)
  return {
    ordered: rows,
    order: rows,
    finished: true,
    laps,
    player,
    finishTable() {
      assert.equal(player.retired, 0)
      return rows
    },
  }
}
const seeds = []
for (const [i, layout] of [1, 3, 2, 4, 0, 5].entries()) {
  const stage = api.seasonRound()
  assert.equal(stage.layout, layout)
  assert.equal(stage.weather, [0, 1, 2, 0, 1, 0][i])
  assert.equal(stage.round, i + 1)
  assert.equal(stage.paint, 3)
  assert.equal(stage.laps, 5)
  assert.equal(stage.difficulty, 1)
  assert.equal(stage.grid, undefined)
  assert(!api.saveRound(result()))
  assert(!api.saveGrid([7, 7, 7]))
  const grid = [...ids.slice(i), ...ids.slice(0, i)]
  assert(api.saveGrid(i % 2 ? grid : grid.map((id) => ({ id, time: 93 + id }))))
  seeds.push(stage.seed)
  api = await load(i)
  const restored = api.seasonRound()
  assert.deepEqual(restored.grid, grid)
  assert.equal(restored.seed, stage.seed)
  restored.grid.reverse()
  assert.deepEqual(api.seasonRound().grid, grid)
  const field = ids.filter((id) => id !== playerId && id !== mate)
  const complete =
    i === 2
      ? result([...field, mate, playerId], [playerId])
      : result([playerId, mate])
  assert(!api.saveRound({ ...complete, solo: 1 }))
  assert(!api.saveRound({ ...complete, finished: false }))
  assert(!api.saveRound({ ...complete, laps: 1 }))
  assert(api.saveRound(complete))
  assert(!api.saveRound(complete))
  const board = api.championshipPoints()
  assert.equal(board.player.results.length, i + 1)
  assert.equal(board.player.results[i].grid, grid.indexOf(playerId) + 1)
  assert.equal(board.player.points, (i + 1 - Number(i >= 2)) * 25)
  assert.equal(board.constructor.points, (i + 1 - Number(i >= 2)) * 43)
  assert.equal(
    board.drivers.reduce((sum, d) => sum + d.points, 0),
    board.teams.reduce((sum, t) => sum + t.points, 0),
  )
}
assert.equal(new Set(seeds).size, 6)
assert.equal(api.seasonRound(), null)
assert(!api.saveGrid(ids))
assert(!api.saveRound(result()))
const final = api.championshipPoints()
assert.equal(final.player.rank, 1)
assert.equal(final.player.wins, 5)
assert.equal(final.player.podiums, 5)
assert.equal(final.player.results[2].position, null)
assert.equal(final.constructor.podiums, 10)
assert.equal(final.constructor.rank, 1)
assert.equal([...store.keys()].length, 1)
console.log(
  'Six rounds, qualifying reload, team lock, result deduplication, DNF snapshot and driver/team points verified.',
)

// 25+1 equals 18+8. Countback puts the winner first.
store.clear()
assert(api.startSeason(3, 3, 2))
assert(api.saveGrid(ids))
assert(api.saveRound(result([playerId, 0], [], 3)))
assert(api.saveGrid(ids))
assert(api.saveRound(result([1, 2, 3, 4, 5, 0, 6, 8, 9, playerId], [], 3)))
const countback = api.championshipPoints()
const rival = countback.drivers.find((d) => d.id === 0)
assert.equal(rival.points, countback.player.points)
assert(countback.player.rank < rival.rank)
const key = [...store.keys()][0]
store.set(key, '{damaged')
assert.equal(api.seasonRound(), null)
assert(api.startSeason(3, 12, 0))
assert.equal(api.seasonRound().laps, 12)
console.log(
  'Countback, corrupt save recovery and 12-lap championship verified.',
)

// Restore the original v1 save shape. Changed tabs and repeated imports
// must never award another qualifying bonus or consume an offer.
store.clear()
api = await load('career')
assert.equal(api.careerProfile(), null)
assert(api.startSeason(3, 5, 1))
const signing = api.careerProfile()
assert.equal(signing.season, 1)
assert.equal(signing.target, 36)
assert.equal(signing.points, 0)
assert(!api.acceptOffer(3))
const pole = [playerId, ...ids.filter((id) => id !== playerId)]
assert(api.saveGrid(pole))
const qualified = api.careerProfile()
assert(qualified.reputation > signing.reputation)
api = await load('qualifying')
assert.deepEqual(api.careerProfile(), qualified)
assert.equal(qualified.poles, 1)
assert(api.saveRound(result([playerId, mate])))
const finished = api.careerProfile()
assert(finished.reputation > qualified.reputation)
assert(finished.relationship > signing.relationship)
assert.equal(finished.shared, 1)
assert.equal(finished.poles, 1)
const previous = JSON.parse(store.get(key))
delete previous.rounds[0].contacts
store.set(key, JSON.stringify(previous))
api = await load('v1')
assert.deepEqual(api.careerProfile(), finished)
assert(!api.acceptOffer(1))

const other = ids.find((id) => id !== mate && id !== playerId)
const hit = result([playerId, other, mate])
hit.incidents = [
  { ids: [playerId, mate], force: 9 },
  { ids: [other, playerId], force: 6 },
  { ids: [playerId], wall: true, force: 11 },
  { ids: [other, mate], force: 6 },
  { ids: [playerId, other], force: 0.7 },
]
assert(api.saveGrid(pole))
assert(api.saveRound(hit))
const contest = api.careerProfile()
assert.equal(contest.contacts, 2)
assert(contest.relationship < finished.relationship)
assert.equal(contest.rival, roster[other][0])
assert(contest.rivalry > 20)
assert(contest.met)
assert(!contest.offers.length)
for (let i = 2; i < 6; i++) {
  assert(api.saveGrid(pole))
  assert(api.saveRound(result([playerId, mate])))
}
const firstSeason = api.careerProfile()
assert.equal(firstSeason.points, 150)
assert.equal(firstSeason.wins, 6)
assert.equal(firstSeason.offers.length, 6)
assert(firstSeason.offers.includes(3))
assert(!api.acceptOffer(6))
assert.deepEqual(api.careerProfile(), firstSeason)
const alternate = firstSeason.offers.find((t) => t !== 3)
const terms = firstSeason.terms.find((t) => t.team === alternate)
assert(api.acceptOffer(alternate))
assert(!api.acceptOffer(alternate))
api = await load('transfer')
const next = api.careerProfile()
assert.equal(next.season, 2)
assert.equal(next.reputation, firstSeason.reputation)
assert.equal(next.target, terms.target)
assert.equal(next.history[0].points, 150)
assert.equal(next.team, alternate)
assert.equal(next.points, 0)
assert.equal(api.seasonRound().round, 1)
assert.equal(api.seasonRound().paint, alternate)
assert.equal(api.seasonRound().grid, undefined)
assert.equal(api.seasonRound().laps, 5)
assert.equal(api.seasonRound().difficulty, 1)
assert(!api.saveRound(result([playerId])))
for (let i = 0; i < 2; i++) {
  const run = result([playerId])
  const field = entryList(alternate)
  for (const row of run.order) row.team = field[row.id][3]
  assert(api.saveGrid(pole))
  assert(api.saveRound(run))
}
assert.equal(api.seasonRound().weather, 3)
assert.equal(api.careerProfile().points, 50)

// Even an entire season of retirements leaves a drive. No forced reset
// and no silent renewal of a missed contract.
store.clear()
assert(api.startSeason(3, 5, 2))
const back = [...ids.filter((id) => id !== playerId), playerId]
for (let i = 0; i < 6; i++) {
  assert(api.saveGrid(back))
  assert(api.saveRound(result(back, [playerId])))
}
const expired = api.careerProfile()
assert(!expired.met)
assert(!expired.offers.includes(3))
assert(expired.offers.length > 0 && expired.offers.length < 5)
assert(!api.acceptOffer(3))
assert(api.acceptOffer(expired.offers[0]))
assert.equal(api.careerProfile().season, 2)
console.log(
  'Career persistence, legacy grids, rivalry, team trust, transfers and missed targets verified.',
)
