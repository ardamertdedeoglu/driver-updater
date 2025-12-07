const { contextBridge, ipcRenderer } = require('electron');

console.log('Preload script loading...');

// Expose protected methods to renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  // Driver scanning
  scanDrivers: () => ipcRenderer.invoke('scan-drivers'),
  getDriverDetails: (hardwareId: string) => ipcRenderer.invoke('get-driver-details', hardwareId),
  
  // Update checking
  checkUpdates: () => ipcRenderer.invoke('check-updates'),
  checkSingleUpdate: (driver: any) => ipcRenderer.invoke('check-single-update', driver),
  
  // Installation
  installDriver: (update: any) => ipcRenderer.invoke('install-driver', update),
  onInstallProgress: (callback: (progress: any) => void) => {
    ipcRenderer.on('install-progress', (_event: any, progress: any) => callback(progress));
  },
  removeInstallProgressListener: () => {
    ipcRenderer.removeAllListeners('install-progress');
  },
  
  // Backup
  createBackup: () => ipcRenderer.invoke('create-backup'),
  listBackups: () => ipcRenderer.invoke('list-backups'),
  restoreBackup: (backupId: string) => ipcRenderer.invoke('restore-backup', backupId),
  
  // System
  isAdmin: () => ipcRenderer.invoke('is-admin'),
  restartAsAdmin: () => ipcRenderer.invoke('restart-as-admin'),
  getRestorePoints: () => ipcRenderer.invoke('get-restore-points'),
  
  // App info
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
});
