import { colors, names } from './car.js'
export const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)]
const icons = {
  cup: '<path d="M6 3h12v5c0 5-3 8-6 8s-6-3-6-8V3ZM6 5H2c0 4 1.8 7 5.5 7.5M18 5h4c0 4-1.8 7-5.5 7.5M12 16v5M7 21h10"/>',
  wheel:
    '<circle cx="12" cy="12" r="10"/><path d="M2 11c4-3 16-3 20 0m-20 1c5 0 8 3 8 10m12-10c-5 0-8 3-8 10"/><circle cx="12" cy="12" r="1"/>',
  flag: '<path d="M4 21V4q4-3 8-1t8 0v11q-4 2-8 0t-8 0"/><path fill="currentColor" stroke="none" d="M4 4l5-1v5l-5 1zm5 4 6 1v5l-6-1zm6-4h5v5h-5z"/>',
  track:
    '<path d="m3 14 3-7a3 3 0 0 1 3-2l11 1q4 1 0 5l-4 2q-2 1-2 3v2q0 4-5 2l-5-2q-2-1-1-4Z"/>',
  car: '<path d="M3 15v-4l2-2h14l2 2v4M5 9l2-5h10l2 5M6 15h12M8 12H5m14 0h-3M3 15v3h3v-3m12 0v3h3v-3M3 8H2m20 0h-1"/>',
  tune: '<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  keys: '<rect x="1.5" y="5" height="14" width="21" rx="2"/><path d="M5 9h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1M19 9h.1M5 12h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1M19 12h.1M8 15.4h8"/>',
  arrows: '<path d="m5 6 6 6-6 6m8-12 6 6-6 6"/>',
  gear: '<path d="m9.5 2-.6 2.6-1.7.9-2.6-.6-2.3 4 2 2v2.2l-2 2 2.3 4 2.6-.6 1.7.9.6 2.6h5l.6-2.6 1.7-.9 2.6.6 2.3-4-2-2v-2.2l2-2-2.3-4-2.6.6-1.7-.9L14.5 2z"/><circle cx="12" cy="12" r="3.4"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q6 7 0 14"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  cam: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  pause: '<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  bolt: '<path fill="currentColor" d="M13 2 4 13h7l-1 9 10-12h-8z"/>',
}
export const icon = (i) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[i] + '</svg>'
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
