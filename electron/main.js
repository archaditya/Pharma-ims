const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron')
const path = require('path')
const fs = require('fs')
const { fork } = require('child_process')

const isDev = process.env.NODE_ENV === 'development'

let mainWindow
let apiProcess

// ─── Get the database path for production ─────────────────────────────────────
// In production, store the SQLite database in the OS user data directory:
//   Windows: C:\Users\<user>\AppData\Roaming\pharma-ims\
//   macOS:   ~/Library/Application Support/pharma-ims/
//   Linux:   ~/.config/pharma-ims/
function getProductionDbPath() {
  const dataDir = path.join(app.getPath('userData'), 'data')
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })
  return path.join(dataDir, 'pharma_ims.sqlite')
}

// ─── Start Express API as child process ───────────────────────────────────────
function startApiServer() {
  const serverPath = path.join(__dirname, '../src/main/server.js')
  const dbPath = getProductionDbPath()

  apiProcess = fork(serverPath, [], {
    env: {
      ...process.env,
      NODE_ENV: process.env.NODE_ENV || 'production',
      DB_PATH: dbPath,
    },
    silent: false,
  })

  apiProcess.on('message', (msg) => {
    if (msg === 'ready') console.log('[Electron] API server is ready')
  })

  apiProcess.on('error', (err) => console.error('[Electron] API error:', err))

  apiProcess.on('exit', (code) => {
    if (code !== 0) console.error(`[Electron] API exited with code ${code}`)
  })
}

// ─── Create browser window ────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,    // security: isolate renderer from Node
      nodeIntegration: false,    // security: no direct Node in renderer
      sandbox: false,
      devTools: isDev,           // disable developer tools completely in production
    },
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    show: false, // show after ready-to-show
  })

  const url = isDev
    ? 'http://localhost:5173'
    : `file://${path.join(__dirname, '../dist/index.html')}`

  mainWindow.loadURL(url)

  mainWindow.once('ready-to-show', () => mainWindow.show())

  // To manually open DevTools in development, press Ctrl+Shift+I or F12.
  // We disabled automatic opening on startup to avoid cluttering the screen.
  // if (isDev) mainWindow.webContents.openDevTools()

  mainWindow.on('closed', () => { mainWindow = null })
}

// ─── IPC handlers ─────────────────────────────────────────────────────────────
ipcMain.handle('dialog:openFile', async (_, options) => {
  const result = await dialog.showOpenDialog(mainWindow, options)
  return result
})

ipcMain.handle('dialog:saveFile', async (_, options) => {
  const result = await dialog.showSaveDialog(mainWindow, options)
  return result
})

ipcMain.handle('shell:openExternal', async (_, url) => {
  await shell.openExternal(url)
})

ipcMain.handle('app:getVersion', () => app.getVersion())

// ─── App lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  if (!isDev) startApiServer()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (apiProcess) apiProcess.kill()
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  if (apiProcess) apiProcess.kill()
})
