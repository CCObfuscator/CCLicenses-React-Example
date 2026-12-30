'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// The only functions of the main process that the page can use.
contextBridge.exposeInMainWorld('desktop', {
  savedKey: () => ipcRenderer.invoke('license:saved-key'),
  signIn: (key) => ipcRenderer.invoke('license:sign-in', key),
  onLicenseLost: (callback) => ipcRenderer.on('license:lost', (_event, message) => callback(message)),
  status: () => ipcRenderer.invoke('app:status'),
});
