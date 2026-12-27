// One set of controls per seat. Store absolute poses on the host-side car
// so scrubbing a replay never needs to infer hand movement from gear changes.
function smooth(t) {
  const u = Math.max(0, Math.min(t, 1))
  return u * u * (3 - 2 * u)
}

export function driverMotion() {
  let gear,
    overRev = 0,
    pull = 0,
    age = 1,
    boxAge = 1,
    boostTravel = 0

  function move(p, dt, boost) {
    const driving = !p.reverse && !p.retired && !p.finish && !p.pit && !p.spin
    const change = p.gear - gear
    if (!driving) {
      pull = boostTravel = 0
      boxAge = 1
    } else if (Math.abs(change) === 1 && (p.shift > 0 || dt >= 0.075)) {
      // Positive pulls operate the right paddle. Keep the hold visible
      // through a full gearbox cut, even when rendering at 10 Hz.
      pull = change
      age = 0
    } else if (p.overRev > overRev + 0.02) {
      pull = -0.65
      age = 0
    }
    gear = p.gear
    overRev = p.overRev
    age += dt
    boxAge += dt
    const duration = p.manual ? 0.215 : 0.16
    p.shiftPull =
      pull * smooth(age / 0.035) * smooth((duration - age) / (duration - 0.09))
    // ERS deployment can be automatic. Only animate a physical button input.
    boostTravel = Math.max(
      0,
      Math.min(1, boostTravel + (driving && boost ? dt / 0.085 : -dt / 0.135)),
    )
    p.boostPress = smooth(boostTravel)
    p.boxPress = smooth(boxAge / 0.105) * smooth((0.345 - boxAge) / 0.145)
  }

  return {
    move,
    box() {
      boxAge = 0
    },
  }
}
