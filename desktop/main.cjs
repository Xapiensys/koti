const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('node:path');
const https = require('node:https');

const CURRENT_VERSION = app.getVersion();
const VERSION_FEED = 'https://xapiensys.github.io/koti/latest.json';
const LATEST_EXE_URL = 'https://github.com/Xapiensys/koti/releases/latest/download/Koti-PC.exe';

function checkUpdatesInBackground(win) {
  https
    .get(VERSION_FEED, (res) => {
      if (res.statusCode !== 200) return;
      let raw = '';
      res.on('data', (chunk) => (raw += chunk));
      res.on('end', () => {
        try {
          const data = JSON.parse(raw);
          if (data && data.version && data.version !== CURRENT_VERSION) {
            dialog
              .showMessageBox(win, {
                type: 'info',
                title: 'Actualización de Koti disponible',
                message: `Nueva versión ${data.version} disponible`,
                detail: data.notes || 'Incluye mejoras de diseño y velocidad de Xapiensys.',
                buttons: ['Descargar actualización', 'Más tarde'],
                defaultId: 0,
              })
              .then(({ response }) => {
                if (response === 0) shell.openExternal(LATEST_EXE_URL);
              });
          }
        } catch {
          // Silencioso si no hay red
        }
      });
    })
    .on('error', () => {});
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1340,
    height: 860,
    minWidth: 380,
    minHeight: 600,
    backgroundColor: '#0a0a0f',
    autoHideMenuBar: true,
    title: 'Koti — Cotizador en 30s | Xapiensys',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.loadFile(path.join(__dirname, 'web', 'index.html'));
  setTimeout(() => checkUpdatesInBackground(win), 3500);
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
