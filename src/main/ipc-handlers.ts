import { IpcMain, app } from 'electron';
import { DriverScanner } from './services/driver-scanner';
import { SecurityService } from './services/security-service';
import { BackupService } from './services/backup-service';
import { InstallerService } from './services/installer-service';
import { UpdateChecker } from './services/update-checker';
import { WindowsUpdateService } from './services/windows-update-service';
import { RuntimeUpdatesService } from './services/runtime-updates-service';
import { DriverDatabase } from '../database/db';

const driverScanner = new DriverScanner();
const securityService = new SecurityService();
const backupService = new BackupService();
const installerService = new InstallerService(securityService, backupService);
const updateChecker = new UpdateChecker();
const windowsUpdateService = new WindowsUpdateService();
const runtimeUpdatesService = new RuntimeUpdatesService();

export function registerIpcHandlers(ipcMain: IpcMain): void {
  // ==================== Driver Scanning ====================
  
  ipcMain.handle('scan-drivers', async () => {
    try {
      return await driverScanner.scanAllDrivers();
    } catch (error) {
      console.error('Error scanning drivers:', error);
      throw error;
    }
  });

  ipcMain.handle('get-driver-details', async (_event, hardwareId: string) => {
    try {
      return await driverScanner.getDriverDetails(hardwareId);
    } catch (error) {
      console.error('Error getting driver details:', error);
      throw error;
    }
  });

  // ==================== Update Checking ====================

  ipcMain.handle('check-updates', async () => {
    try {
      const drivers = await driverScanner.scanAllDrivers();
      return await updateChecker.checkAllUpdates(drivers);
    } catch (error) {
      console.error('Error checking updates:', error);
      throw error;
    }
  });

  ipcMain.handle('check-single-update', async (_event, driver) => {
    try {
      return await updateChecker.checkSingleUpdate(driver);
    } catch (error) {
      console.error('Error checking single update:', error);
      throw error;
    }
  });

  // ==================== Installation ====================

  ipcMain.handle('install-driver', async (event, update) => {
    try {
      const result = await installerService.installDriver(update, (progress) => {
        event.sender.send('install-progress', progress);
      });

      // Clear cache after successful installation to force fresh version check
      if (result.success) {
        console.log('Installation successful, clearing driver cache...');
        const db = DriverDatabase.getInstance();
        // Clear cache for this vendor
        const hardwareId = update.currentDriver?.hardwareId || '';
        const vendorMatch = hardwareId.match(/VEN_([0-9A-Fa-f]{4})/i);
        if (vendorMatch) {
          const vendorId = vendorMatch[1].toUpperCase();
          db.clearVendorCache(vendorId);
          console.log(`Cleared cache for vendor ${vendorId}`);
        }
      }

      return result;
    } catch (error) {
      console.error('Error installing driver:', error);
      throw error;
    }
  });

  // ==================== Backup ====================

  ipcMain.handle('create-backup', async () => {
    try {
      return await backupService.createBackup();
    } catch (error) {
      console.error('Error creating backup:', error);
      throw error;
    }
  });

  ipcMain.handle('list-backups', async () => {
    try {
      return await backupService.listBackups();
    } catch (error) {
      console.error('Error listing backups:', error);
      throw error;
    }
  });

  ipcMain.handle('restore-backup', async (_event, backupId: string) => {
    try {
      return await backupService.restoreBackup(backupId);
    } catch (error) {
      console.error('Error restoring backup:', error);
      throw error;
    }
  });

  // ==================== System ====================

  ipcMain.handle('is-admin', async () => {
    return securityService.isAdmin();
  });

  ipcMain.handle('restart-as-admin', async () => {
    return securityService.restartAsAdmin();
  });

  ipcMain.handle('get-restore-points', async () => {
    try {
      return await backupService.getRestorePoints();
    } catch (error) {
      console.error('Error getting restore points:', error);
      throw error;
    }
  });

  ipcMain.handle('get-app-version', () => {
    return app.getVersion();
  });

  // ==================== Driver Store (DISM) ====================

  ipcMain.handle('scan-driver-store', async () => {
    try {
      return await driverScanner.scanDriverStore();
    } catch (error) {
      console.error('Error scanning driver store:', error);
      throw error;
    }
  });

  ipcMain.handle('get-driver-store-stats', async () => {
    try {
      return await driverScanner.getDriverStoreStats();
    } catch (error) {
      console.error('Error getting driver store stats:', error);
      throw error;
    }
  });

  // ==================== Windows Update ====================

  ipcMain.handle('check-windows-updates', async () => {
    try {
      return await windowsUpdateService.checkForDriverUpdates();
    } catch (error) {
      console.error('Error checking Windows updates:', error);
      throw error;
    }
  });

  ipcMain.handle('install-windows-update', async (_event, updateId: string) => {
    try {
      return await windowsUpdateService.installUpdate(updateId);
    } catch (error) {
      console.error('Error installing Windows update:', error);
      throw error;
    }
  });

  ipcMain.handle('install-all-windows-updates', async () => {
    try {
      return await windowsUpdateService.installAllDriverUpdates();
    } catch (error) {
      console.error('Error installing all Windows updates:', error);
      throw error;
    }
  });

  ipcMain.handle('get-windows-update-history', async () => {
    try {
      return await windowsUpdateService.getDriverUpdateHistory();
    } catch (error) {
      console.error('Error getting Windows update history:', error);
      throw error;
    }
  });

  // ==================== Runtime Updates (Java, VC++, .NET, XNA) ====================

  ipcMain.handle('scan-runtime-updates', async () => {
    try {
      return await runtimeUpdatesService.scanAndCheckUpdates();
    } catch (error) {
      console.error('Error scanning runtime updates:', error);
      throw error;
    }
  });

  ipcMain.handle('install-runtime-update', async (_event, update: any) => {
    try {
      return await runtimeUpdatesService.installUpdate(update);
    } catch (error) {
      console.error('Error installing runtime update:', error);
      throw error;
    }
  });
}
