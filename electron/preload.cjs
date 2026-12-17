const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  isWindowsStore: Boolean(process.windowsStore),
  setStreakBrand:(stage,streak)=>ipcRenderer.send('streak-brand',stage,streak),
  setAppLogoIcon:(dataUrl,tooltip)=>ipcRenderer.send('app-logo-icon',dataUrl,tooltip),
  streakReminder:(stage,lang,payload)=>ipcRenderer.send('streak-reminder',stage,lang,payload),
  notify: (payload) =>
    ipcRenderer.invoke('notify', {
      title: payload?.title,
      body: payload?.body,
      tag: payload?.tag,
      targetView: payload?.targetView === 'focus' ? 'focus' : 'board',
      silent: Boolean(payload?.silent),
      onlyWhenBackground: Boolean(payload?.onlyWhenBackground),
    }),
  setLaunchAtStartup: (payload) => ipcRenderer.invoke('set-launch-at-startup', payload),
  getStartupStatus: () => ipcRenderer.invoke('get-startup-status'),
  setTitleBarTheme: (payload) => ipcRenderer.invoke('set-titlebar-theme', payload),
  saveMediaAsset: (payload) => ipcRenderer.invoke('media-save', payload),
  deleteMediaAsset: (assetKey) => ipcRenderer.invoke('media-delete', assetKey),
  listMediaAssets: () => ipcRenderer.invoke('media-list'),
  getMediaBaseUrl: () => ipcRenderer.invoke('media-base-url'),
  focusWindow: () => ipcRenderer.invoke('focus-window'),
  setCloseToTray: (enabled) => ipcRenderer.invoke('set-close-to-tray', enabled),
  setFocusFullscreen: (enabled) => ipcRenderer.invoke('set-focus-fullscreen', Boolean(enabled)),
  onFullscreenChange: (cb) => {
    const handler = (_event, on) => cb(Boolean(on));
    ipcRenderer.on('fullscreen-changed', handler);
    return () => ipcRenderer.removeListener('fullscreen-changed', handler);
  },
  onWindowVisibility: (cb) => {
    const handler = (_event, hidden) => cb(Boolean(hidden));
    ipcRenderer.on('window-visibility', handler);
    return () => ipcRenderer.removeListener('window-visibility', handler);
  },
  onNavigate: (cb) => {
    const handler = (_event, view) => cb(view);
    ipcRenderer.on('navigate', handler);
    return () => ipcRenderer.removeListener('navigate', handler);
  },
  onSystemPowerEvent: (cb) => {
    const handler = (_event, powerEvent) => cb(powerEvent);
    ipcRenderer.on('system-power-event', handler);
    return () => ipcRenderer.removeListener('system-power-event', handler);
  },
  onTrayFocusAction: (cb) => {
    const handler = (_event, action) => cb(action);
    ipcRenderer.on('tray-focus-action', handler);
    return () => ipcRenderer.removeListener('tray-focus-action', handler);
  },
  setTaskbarProgress: (progress, mode) => ipcRenderer.send('set-taskbar-progress', progress, mode),
  updateMiniClock: (payload) => ipcRenderer.send('update-mini-clock', payload),
  enterMiniClock: () => ipcRenderer.invoke('enter-mini-clock'),
  fetchLyrics: (query) => ipcRenderer.invoke('fetch-lyrics', query),
  fetchYoutubeCaptions: (videoId) => ipcRenderer.invoke('fetch-youtube-captions', videoId),
  pollYoutubePlayback: () => ipcRenderer.invoke('poll-youtube-playback'),
  seekYoutubeTo: (sec) => ipcRenderer.invoke('seek-youtube-to', sec),
  fetchYoutubeChapters: (videoId) => ipcRenderer.invoke('fetch-youtube-chapters', videoId),
  fetchNeteaseLyrics: (query) => ipcRenderer.invoke('fetch-netease-lyrics', query),
  fetchKugouLyrics: (query) => ipcRenderer.invoke('fetch-kugou-lyrics', query),
  onMiniClockAction: (cb) => {
    const handler = (_event, action) => cb(action);
    ipcRenderer.on('mini-clock-action', handler);
    return () => ipcRenderer.removeListener('mini-clock-action', handler);
  },
  onMiniClockQuickNote: (cb) => {
    const handler = (_event, payload) => {
      if (typeof payload === 'string') {
        cb({ text: payload, target: 'plan' });
      } else if (payload && typeof payload === 'object') {
        cb({
          text: typeof payload.text === 'string' ? payload.text : '',
          target: payload.target === 'memory' ? 'memory' : 'plan',
        });
      }
    };
    ipcRenderer.on('mini-clock-quick-note-text', handler);
    return () => ipcRenderer.removeListener('mini-clock-quick-note-text', handler);
  },
  updateGlobalShortcuts: (cfg) => ipcRenderer.invoke('update-global-shortcuts', cfg),
  saveAutoBackup: (dateKey, jsonString) =>
    ipcRenderer.invoke('auto-backup-save', dateKey, jsonString),
  listAutoBackups: () => ipcRenderer.invoke('auto-backup-list'),
  readAutoBackup: (fileName) => ipcRenderer.invoke('auto-backup-read', fileName),
  onGlobalAction: (cb) => {
    const handler = (_event, action) => cb(action);
    ipcRenderer.on('global-action', handler);
    return () => ipcRenderer.removeListener('global-action', handler);
  },
  setWindowGuard: (enabled) => ipcRenderer.send('set-window-guard', Boolean(enabled)),
  setWindowGuardInspector: (enabled) => ipcRenderer.send('set-window-guard-inspector', Boolean(enabled)),
  onActiveWindow: (cb) => {
    const handler = (_event, info) => cb(info);
    ipcRenderer.on('active-window-changed', handler);
    return () => ipcRenderer.removeListener('active-window-changed', handler);
  },
  enforceDistractionBlock: (payload) => ipcRenderer.invoke('enforce-distraction-block', payload),
  listRunningApps: () => ipcRenderer.invoke('list-running-apps'),
  getSyncConfig: () => ipcRenderer.invoke('sync-get-config'),
  pickSyncFolder: () => ipcRenderer.invoke('sync-pick-folder'),
  pushSyncFile: (payload) => ipcRenderer.invoke('sync-push-file', payload),
  pullSyncFile: () => ipcRenderer.invoke('sync-pull-file'),
  checkAppUpdate: () => ipcRenderer.invoke('check-app-update'),
  openExternalUrl: (url) => ipcRenderer.invoke('open-external-url', url),
});
