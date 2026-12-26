'use strict'
const { createHash } = require('node:crypto')

const gameURL = 'apex://game/'
// Circuit changes update the hash, then reload the same document.
function isGame(url) {
  return typeof url === 'string' && /^apex:\/\/game\/(?:#(?:story-)?[0-5])?$/.test(url)
}

function allowResource(url) {
  return isGame(url) || url.startsWith('data:') || url.startsWith('blob:' + gameURL)
}

function cameraRequest(permission, details) {
  return permission === 'media' && details?.isMainFrame === true &&
    isGame(details.requestingUrl) && Array.isArray(details.mediaTypes) &&
    details.mediaTypes.length === 1 && details.mediaTypes[0] === 'video'
}

// Refuse an accidentally renamed real-team edition. This is an edition
// check, not proof of origin. Only stage a game built from trusted source.
function headersFor(html) {
  const start = html.indexOf('<script>')
  const end = html.indexOf('</script>', start)
  if (!html.includes('<span>Original teams</span>') || html.includes('<span>2025 liveries</span>') ||
      !html.includes('<title>Apex GP') || start < 0 || end <= start + 8) {
    throw new Error('Expected the standalone Apex GP Original Teams HTML. Build it with npm run build in the game source folder.')
  }
  const script = html.slice(start + 8, end).replace(/\r\n?/g, '\n')
  const hash = createHash('sha256').update(script).digest('base64')
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'camera=(self), microphone=(), display-capture=(), geolocation=()',
    'Content-Security-Policy': [
      "default-src 'none'",
      "script-src 'sha256-" + hash + "' 'wasm-unsafe-eval' blob:",
      "style-src 'unsafe-inline'",
      'font-src data:', 'img-src data: blob:', 'media-src data: blob:',
      'worker-src blob:', 'connect-src data: blob:',
      "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
    ].join('; '),
  }
}

module.exports = { gameURL, isGame, allowResource, cameraRequest, headersFor }
