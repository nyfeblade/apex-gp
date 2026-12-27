// Wheel motion belongs to a recorded frame. Keep unwrapped radians between
// samples, even over several revolutions. The renderer can then scrub at
// any rate without integrating a second time. These are presentation fields,
// independent of the simulation packet.
const radius = 0.363
export const frontSpeed = (v, c) => v * (1 - (c?.lock || 0))
export const rearSpeed = (v, c) => v * (1 + 0.31 * (c?.slipRatio || 0))
export function wheelMotion(c, dt) {
  if (c.pit === 2) {
    c.frontRoll = c.rearRoll = 0
    return
  }
  const travel = ((c.reverse ? c.v : -c.v) * dt) / radius
  c.frontRoll = (c.frontRoll || 0) + frontSpeed(travel, c)
  c.rearRoll = (c.rearRoll || 0) + rearSpeed(travel, c)
}
