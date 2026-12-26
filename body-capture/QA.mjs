import { Vector3 } from 'three'
import {
  performancePose,
  captureStride,
  captureStep,
} from './story-body-capture.js'
import assert from 'node:assert/strict'
for (const driver of [false, true])
  for (const speaking of [0, 1]) {
    let prior,
      travel = 0,
      speed = 0,
      rotation = 0,
      count = 0
    for (let i = 0; i < 60 * 60; i++) {
      const pose = performancePose(i / 60, driver, speaking, 4, (i / 80) | 0)
      for (const side of [-1, 1]) {
        const key = side < 0 ? 'right' : 'left'
        const shoulder = new Vector3(side * (driver ? 0.197 : 0.173), 0.398, 0)
        assert.ok(pose[key].distanceTo(shoulder) <= 0.5261)
        if (prior) {
          const dt = pose[key].distanceTo(prior[key])
          travel += dt
          speed = Math.max(speed, dt * 60)
          rotation = Math.max(
            rotation,
            ...['x', 'y', 'z'].map((k) => Math.abs(pose[k] - prior[k]) * 60),
          )
        }
      }
      prior = pose
      count++
    }
    for (const side of [-1, 1]) {
      for (const u of [-0.365, 1.14])
        assert.ok(Math.abs(captureStep(driver, side, u).roll) < 0.0001)
      const a = captureStride(driver, 0, side),
        b = captureStride(driver, 2, side)
      for (const q in a) assert.ok(Math.abs(a[q] - b[q]) < 0.0001)
    }
    console.log({ driver, speaking, count, travel, speed, rotation })
  }
