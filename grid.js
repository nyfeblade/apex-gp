// One-based base-12 permutation code. The complete twelve-car starting order
// fits without rounding in a single numeric packet slot (12^12 < 2^53).
const canonical = Array.from({ length: 12 }, (_, i) => i)
function valid(order) {
  return order?.length === 12 && canonical.every((i) => order.includes(i))
}
export function gridCode(grid) {
  return valid(grid) ? grid.reduce((n, id) => n * 12 + id, 0) + 1 : 0
}
export function startingOrder(options) {
  let order = canonical.slice()
  if (valid(options.grid)) order = Array.from(options.grid)
  else if (options.gridCode) {
    let encoded = options.gridCode - 1
    const slots = []
    for (let i = 0; i < 12; i++) {
      slots.unshift(encoded % 12)
      encoded = Math.floor(encoded / 12)
    }
    if (!encoded && valid(slots)) order = slots
  }
  const slot = options.gridSlot
  if (Number.isInteger(slot) && slot >= 0 && slot < 12) {
    order.splice(order.indexOf(7), 1)
    order.splice(slot, 0, 7)
  }
  return order
}
