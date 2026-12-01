const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('launcher', {
  config: () => ipcRenderer.invoke('launcher:config'),
  check: () => ipcRenderer.invoke('launcher:check'),
  install: () => ipcRenderer.invoke('launcher:install'),
  chooseInstallFolder: () => ipcRenderer.invoke('launcher:choose-install-folder'),
  open: () => ipcRenderer.invoke('launcher:open'),
  onProgress: callback => ipcRenderer.on('launcher:progress', (_, value) => callback(value))
});
