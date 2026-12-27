import { gap } from './race.js'
import { wheelPlumes } from './wheel-plumes.js'
export function effects(scene, roadY) {
  const plume = wheelPlumes(scene, roadY)
  function update(r, dt, enabled) {
    let p = r.player
    if (!enabled) {
      plume.reset()
      return
    }
    plume.begin(r, dt)
    for (let c of r.cars) {
      if (
        c.finish ||
        c.cleared ||
        c.pit ||
        (Math.abs(gap(c, p)) > 96 &&
          (!r.player2 || Math.abs(gap(c, r.player2)) > 96))
      ) {
        continue
      }
      plume.emit(c, r.elapsed)
    }
    plume.draw()
  }
  return {
    fire: plume.fire,
    update,
    reset() {
      plume.reset()
    },
  }
}
