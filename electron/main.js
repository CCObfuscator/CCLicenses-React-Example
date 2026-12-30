'use strict';

const path = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');

const license = require('./license');

let window = null;

function createWindow() {
  window = new BrowserWindow({
    width: 900,
    height: 600,
    minWidth: 380,
    minHeight: 420,
    backgroundColor: '#0f1115',
    autoHideMenuBar: true,
    // Electron already isolates the page from Node.js. Do not turn that off.
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  // The window only shows this program: nothing can take it to another address or open a new one.
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const devServer = app.isPackaged ? undefined : process.env.DEV_SERVER;
  if (devServer) window.loadURL(devServer);
  else window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

ipcMain.handle('license:saved-key', () => license.savedKey());
ipcMain.handle('license:sign-in', (_event, key) => license.signIn(String(key).trim(), (message) => window?.webContents.send('license:lost', message)));

// ---- Your program starts here ----
// The page can be read and changed by anyone, so hiding a button there protects nothing. Put what is worth
// paying for in this process, and start each function with requireLicense().
ipcMain.handle('app:status', () => {
  const guard = license.requireLicense();
  // Tip: keep something it needs on the server, such as a variable or a file, and ask for it here:
  //   const settings = await guard.client.variable('settings');
  return { expiresAt: guard.expiresAt.getTime() };
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => license.signOut().finally(() => app.quit()));
