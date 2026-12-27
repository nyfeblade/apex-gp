import { icon } from './icons.js'
export { icon } from './icons.js'
import { colors, names } from './car.js'
export const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)]
export function setupIcons(badges) {
  for (const el of $$('[data-icon]')) el.innerHTML = icon(el.dataset.icon)
  for (let i = 0; i < colors.length; i++) {
    const b = document.createElement('button')
    b.style.setProperty('--paint', colors[i])
    b.title = names[i]
    b.ariaLabel = names[i] + ' livery'
    b.className = i ? '' : 'active'
    const icon = document.createElement('canvas')
    icon.width = 140
    icon.height = 98
    badges(icon.getContext('2d'), i)
    b.append(icon)
    $('#palette').append(b)
  }
}
