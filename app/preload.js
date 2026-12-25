const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('nudge', {
  send: (type, data, more) => ipcRenderer.send('nudge', type, data, more),
  pathOf: (f) => { try { return webUtils.getPathForFile(f); } catch { return ''; } },
  on: (fn) => ipcRenderer.on('nudge', (_e, type, data) => fn(type, data)),
});
