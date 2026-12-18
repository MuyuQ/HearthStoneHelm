const { contextBridge, ipcRenderer } = require('electron');

const themeArg = (process.argv || []).find((a) => a.startsWith('--hs-theme-mode='));
const initialThemeMode = themeArg ? themeArg.slice('--hs-theme-mode='.length) : '';

const isOverlay = process.argv.includes('--hs-match-overlay');
contextBridge.exposeInMainWorld('hsDesktop', isOverlay ? {
  isElectron: true,
  platform: process.platform,
  onOverlay: (receive) => {
    const handler = (_event, data) => receive(data);
    ipcRenderer.on('hs:match-data', handler);
    ipcRenderer.send('hs:match-ready');
    return () => ipcRenderer.removeListener('hs:match-data', handler);
  },
  overlayLayout: (height, stopRect) => ipcRenderer.send('hs:match-layout', height, stopRect),
  forceStopBackend: () => ipcRenderer.invoke('hs:force-stop-backend'),
} : {
  isElectron: true,
  updateOverlay: (data) => ipcRenderer.send('hs:match-update', data),
  platform: process.platform,
  initialThemeMode: ['light', 'dark', 'system'].includes(initialThemeMode)
    ? initialThemeMode
    : null,
  notifyThemeChanged: (isDark) => {
    ipcRenderer.send('hs:theme-changed', Boolean(isDark));
  },
  saveThemeMode: (mode, isDark) => {
    ipcRenderer.send('hs:save-theme-mode', String(mode || 'dark'), Boolean(isDark));
  },
  probeEnv: () => ipcRenderer.invoke('hs:env-probe'),
  installEnv: (mirror, boxOnly) => ipcRenderer.invoke('hs:env-install', String(mirror || 'tuna'), boxOnly === true),
  enterCockpit: (destination) => ipcRenderer.invoke('hs:enter-cockpit', destination),
  openEnvWizard: () => ipcRenderer.invoke('hs:open-env-wizard'),
  checkMacPermissions: () => ipcRenderer.invoke('hs:check-mac-permissions'),
  requestMacPermission: (kind) => ipcRenderer.invoke('hs:request-mac-permission', String(kind || 'all')),
  relaunchApp: () => ipcRenderer.invoke('hs:relaunch-app'),
  relaunchAsAdmin: () => ipcRenderer.invoke('hs:relaunch-as-admin'),
  forceStopBackend: () => ipcRenderer.invoke('hs:force-stop-backend'),
  onEnvLog: (callback) => {
    const handler = (_event, line) => callback(line);
    ipcRenderer.on('hs:env-log', handler);
    return () => ipcRenderer.removeListener('hs:env-log', handler);
  },
});
