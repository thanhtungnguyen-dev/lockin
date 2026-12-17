const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('miniClock', {
  onState: (cb) => {
    const handler = (_event, state) => cb(state);
    ipcRenderer.on('mini-clock-state', handler);
    return () => ipcRenderer.removeListener('mini-clock-state', handler);
  },
  onAvatar: (cb) => {
    const handler = (_event, avatar) => cb(avatar);
    ipcRenderer.on('mini-clock-avatar', handler);
    return () => ipcRenderer.removeListener('mini-clock-avatar', handler);
  },
  onBg: (cb) => {
    const handler = (_event, bg) => cb(bg);
    ipcRenderer.on('mini-clock-bg', handler);
    return () => ipcRenderer.removeListener('mini-clock-bg', handler);
  },
  onOpenQuickNote: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('mini-clock-open-quick-note', handler);
    return () => ipcRenderer.removeListener('mini-clock-open-quick-note', handler);
  },
  onOffset: (cb) => {
    const handler = (_event, offsetX) => cb(offsetX);
    ipcRenderer.on('mini-clock-offset', handler);
    return () => ipcRenderer.removeListener('mini-clock-offset', handler);
  },
  togglePause: () => ipcRenderer.send('mini-clock-toggle-pause'),
  restoreMain: () => ipcRenderer.send('mini-clock-restore'),
  dismiss: () => ipcRenderer.send('mini-clock-dismiss'),
  dragStart: () => ipcRenderer.send('mini-clock-drag-start'),
  dragMove: (dx, dy, recenter) =>
    ipcRenderer.send('mini-clock-drag-move', Number(dx) || 0, Number(dy) || 0, Boolean(recenter)),
  reportMetrics: (metrics) => {
    if (metrics && typeof metrics === 'object') {
      ipcRenderer.send('mini-clock-metrics', {
        compactW: Number(metrics.compactW) || 120,
        compactH: Number(metrics.compactH) || 36,
      });
    }
  },
  setInteractive: (on) => ipcRenderer.send('mini-clock-set-interactive', Boolean(on)),
  setExpanded: (expanded) => ipcRenderer.send('mini-clock-set-expanded', Boolean(expanded)),
  snapCenter: () => ipcRenderer.send('mini-clock-snap-center'),
  musicAction: (action) => ipcRenderer.send('mini-clock-music-action', action),
  reactionAction: (action) => ipcRenderer.send('mini-clock-reaction-action', action),
  distractionAction: (payload) => ipcRenderer.send('mini-clock-distraction-action', payload),
  focusWindow: () => ipcRenderer.send('mini-clock-focus-window'),
  submitQuickNote: (payload) => {
    if (typeof payload === 'string') {
      ipcRenderer.send('mini-clock-quick-note', { text: payload, target: 'plan' });
      return;
    }
    if (payload && typeof payload === 'object') {
      ipcRenderer.send('mini-clock-quick-note', {
        text: typeof payload.text === 'string' ? payload.text : '',
        target: payload.target === 'memory' ? 'memory' : 'plan',
      });
    }
  },
});
