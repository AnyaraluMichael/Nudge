const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nudge', {
  send: (type, data) => ipcRenderer.send('nudge', type, data),
  on: (fn) => ipcRenderer.on('nudge', (_e, type, data) => fn(type, data)),
});
