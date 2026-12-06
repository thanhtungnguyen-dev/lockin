const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('miniClock', {
  onState: (cb) => {
    const handler = (_event, state) => cb(state);
    ipcRenderer.on('mini-clock-state', handler);
    return () => ipcRenderer.removeListener('mini-clock-state', handler);
  },
  togglePause: () => ipcRenderer.send('mini-clock-toggle-pause'),
  restoreMain: () => ipcRenderer.send('mini-clock-restore'),
  dismiss: () => ipcRenderer.send('mini-clock-dismiss'),
  dragStart: () => ipcRenderer.send('mini-clock-drag-start'),
  dragMove: (dx, dy) => ipcRenderer.send('mini-clock-drag-move', Number(dx) || 0, Number(dy) || 0),
});
