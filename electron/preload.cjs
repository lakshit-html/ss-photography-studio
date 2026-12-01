const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vowlensDesktop', {
  isElectron: true,
  platform: process.platform,
  version: '1.0.0',
  minimize: () => ipcRenderer.invoke('vowlens:window-minimize'),
  maximizeToggle: () => ipcRenderer.invoke('vowlens:window-maximize-toggle'),
  close: () => ipcRenderer.invoke('vowlens:window-close'),
  selectFolder: (title) => ipcRenderer.invoke('vowlens:select-folder', typeof title === 'string' ? title : undefined),
  openExternalSafe: (url) => ipcRenderer.invoke('vowlens:open-external', typeof url === 'string' ? url : ''),
  exportDiagnostics: (jsonContent) =>
    ipcRenderer.invoke('vowlens:export-diagnostics', typeof jsonContent === 'string' ? jsonContent : ''),
});
