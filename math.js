export { length } from './course-data.js'
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
export const lerp = (a, b, k) => (1 - k) * a + b * k
export const mix = (a, b, s) => lerp(a, b, 1 - Math.exp(-s))
export const mod = (x, n) => ((x % n) + n) % n
