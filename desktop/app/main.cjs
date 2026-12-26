'use strict'
const { app, BrowserWindow, dialog, Menu, protocol, session, systemPreferences } = require('electron')
const { mkdirSync, readFileSync } = require('node:fs')
const path = require('node:path')
const { productName } = require('./package.json')
const { gameURL, isGame, allowResource, cameraRequest, headersFor } = require('./policy.cjs')

app.enableSandbox()
app.setName(productName)
const profile = path.join(app.getPath('appData'), productName)
mkdirSync(profile, { recursive: true })
app.setPath('userData', profile)
app.setPath('sessionData', profile)
protocol.registerSchemesAsPrivileged([
  { scheme: 'apex', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

function installPermissions(ses, win) {
  let asking = false
  function trusted(contents, details) {
    return !win.isDestroyed() && contents === win.webContents &&
      isGame(contents.getURL()) && details?.isMainFrame === true && isGame(details.requestingUrl)
  }
  // Never cache a camera grant. A video request goes through an explicit
  // native prompt, even if the OS previously granted this app camera access.
  ses.setPermissionCheckHandler((contents, permission, origin, details) =>
    permission === 'fullscreen' && trusted(contents, details))
  ses.setPermissionRequestHandler(async (contents, permission, answer, details) => {
    if (!trusted(contents, details)) return answer(false)
    if (permission === 'fullscreen') return answer(true)
    if (asking || !win.isFocused() || !cameraRequest(permission, details)) return answer(false)
    asking = true
    let granted = false
    try {
      const choice = await dialog.showMessageBox(win, {
        type: 'question',
        message: 'Use your camera for steering?',
        detail: 'Camera Wheel processes video locally. Press K in the game to switch it off. No microphone access.',
        buttons: ['Keep camera off', 'Allow camera'],
        defaultId: 0, cancelId: 0, noLink: true,
      })
      if (choice.response === 1 && trusted(contents, details)) {
        granted = process.platform !== 'darwin' || await systemPreferences.askForMediaAccess('camera')
      }
    } catch {
      granted = false
    } finally {
      asking = false
      answer(granted && trusted(contents, details))
    }
  })
  ses.setDisplayMediaRequestHandler((_request, callback) => callback({}))
}

async function openGame() {
  const html = readFileSync(path.join(__dirname, 'game.html'))
  const headers = headersFor(html.toString('utf8'))
  const ses = session.fromPartition('persist:original-teams')
  ses.protocol.handle('apex', req =>
    req.method === 'GET' && isGame(req.url)
      ? new Response(html, { headers })
      : new Response(null, { status: 404 }))
  ses.webRequest.onBeforeRequest(({ url }, done) => done({ cancel: !allowResource(url) }))
  ses.on('will-download', event => event.preventDefault())
  Menu.setApplicationMenu(null)
  const win = new BrowserWindow({
    title: productName, width: 1440, height: 900, minWidth: 840, minHeight: 540,
    show: false, backgroundColor: '#080b11', autoHideMenuBar: true,
    webPreferences: {
      session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false,
      nodeIntegrationInWorker: false, webSecurity: true, webviewTag: false,
      allowRunningInsecureContent: false, devTools: false,
    },
  })
  const wc = win.webContents
  installPermissions(ses, win)
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  wc.on('will-frame-navigate', event => {
    if (!event.isMainFrame || !isGame(event.url)) event.preventDefault()
  })
  wc.on('will-redirect', event => event.preventDefault())
  wc.on('will-attach-webview', event => event.preventDefault())
  wc.on('before-input-event', (event, key) => {
    if (key.type !== 'keyDown' || key.isAutoRepeat) return
    const mac = process.platform === 'darwin'
    if (key.key === 'F11' || (mac && key.meta && key.control && key.code === 'KeyF')) {
      event.preventDefault()
      win.setFullScreen(!win.isFullScreen())
    }
    if (mac && key.meta && key.code === 'KeyQ') {
      event.preventDefault()
      app.quit()
    }
  })
  app.on('second-instance', () => {
    if (win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  win.once('ready-to-show', () => win.show())
  await win.loadURL(gameURL)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(openGame).catch(error => {
    dialog.showErrorBox(productName, 'Could not load the Original Teams game. ' + error.message)
    app.quit()
  })
}
