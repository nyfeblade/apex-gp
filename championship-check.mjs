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
