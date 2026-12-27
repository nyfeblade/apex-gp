// The hosted page can show the real menu and take a launch choice while
// the game bundle, WebGL scene and textures are still being prepared.
export function preview(tracks, distances) {
  const $ = (id) => document.getElementById(id)
  const body = document.body
  const menu = $('home')
  let selection = null,
    settings = {}
  if (globalThis.APEX_STORY) return
  try {
    if (
      sessionStorage.getItem('apex-reopen-setup') ||
      sessionStorage.getItem('apex-start-round')
    )
      return
    settings = JSON.parse(localStorage.getItem('apex-riviera-v4')) || {}
  } catch {}
  const track = globalThis.APEX_LAYOUT
  $('variant').textContent = ' / ' + tracks[track]
  $('trackSize').textContent = distances[track].toFixed(2) + ' km'
  const { solo, quali, laps = 3 } = settings
  $('startLabel').textContent =
    solo === 2
      ? 'Free drive'
      : solo
        ? 'Time trial'
        : quali
          ? 'Qualify'
          : 'Start race'
  $('drivers').textContent = solo ? 'Solo' : '12 drivers'
  $('lapCount').textContent =
    solo === 2 ? 'Open laps' : solo || laps === 1 ? '1 lap' : laps + ' laps'
  $('free').hidden = solo === 2
  const photo = 'url("' + DATA.story.duel + '")'
  $('campaign').style.setProperty('--shot', photo)
  body.style.setProperty('--preview', photo)
  body.classList.add('preparing')
  menu.hidden = false
  const progress = $('loading').querySelector('small')
  progress.setAttribute('role', 'status')
  progress.textContent = 'Loading circuit'
  const message = document.createElement('b')
  progress.before(message)
  function choose(button) {
    selection?.removeAttribute('aria-pressed')
    selection = button === selection ? null : button
    selection?.setAttribute('aria-pressed', 'true')
    message.textContent = selection
      ? selection.innerText.replace(/\s+/g, ' ') + ' selected'
      : ''
  }
  function queue(e) {
    const button = e.target.closest('button')
    if (button && menu.contains(button)) choose(button)
  }
  function key(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Escape') choose(null)
    if (e.code === 'KeyL') choose($('splitRace'))
    if (e.code === 'Enter' && e.target === body && !selection)
      choose($('start'))
  }
  menu.addEventListener('click', queue)
  window.addEventListener('keydown', key)
  globalThis.finishPreview = () => {
    menu.removeEventListener('click', queue)
    window.removeEventListener('keydown', key)
    const target = selection
    choose(null)
    body.classList.remove('preparing')
    body.style.removeProperty('--preview')
    if (target && !menu.hidden) target.click()
    delete globalThis.finishPreview
  }
}
