const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nudge', {
  send: (type, data, more) => ipcRenderer.send('nudge', type, data, more),
  on: (fn) => ipcRenderer.on('nudge', (_e, type, data) => fn(type, data)),
});
