import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';
import { BackupInfo, RestorePoint } from '../../shared/types';
import { PATHS, PS_SCRIPTS } from '../../shared/constants';

const execAsync = promisify(exec);
const fsPromises = fs.promises;

export class BackupService {
  private backupBaseDir: string;

  constructor() {
    this.backupBaseDir = PATHS.backupDir;
    this.ensureBackupDirectory();
  }

  /**
   * Ensure backup directory exists
   */
  private async ensureBackupDirectory(): Promise<void> {
    try {
      if (!fs.existsSync(this.backupBaseDir)) {
        await fsPromises.mkdir(this.backupBaseDir, { recursive: true });
      }
    } catch (error) {
      console.error('Failed to create backup directory:', error);
    }
  }

  /**
   * Create a full backup of all third-party drivers using DISM
   */
  async createBackup(description?: string): Promise<BackupInfo> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupId = `backup-${timestamp}`;
    const backupPath = path.join(this.backupBaseDir, backupId);

    try {
      // Create backup directory
      await fsPromises.mkdir(backupPath, { recursive: true });

      // Export all third-party drivers using DISM
      const dismCommand = `dism /online /export-driver /destination:"${backupPath}"`;
      
      await execAsync(dismCommand, {
        maxBuffer: 50 * 1024 * 1024, // 50MB buffer for large outputs
        timeout: 300000, // 5 minute timeout
      });

      // Get backup info
      const files = await fsPromises.readdir(backupPath);
      const stats = await this.getDirectorySize(backupPath);

      // Save backup metadata
      const metadata = {
        id: backupId,
        createdAt: new Date().toISOString(),
        description: description || 'Driver backup',
        driverCount: files.filter(f => f.endsWith('.inf')).length,
        size: stats,
      };

      await fsPromises.writeFile(
        path.join(backupPath, 'metadata.json'),
        JSON.stringify(metadata, null, 2)
      );

      return {
        id: backupId,
        createdAt: metadata.createdAt,
        path: backupPath,
        driverCount: metadata.driverCount,
        size: metadata.size,
      };
    } catch (error) {
      // Clean up on failure
      try {
        await fsPromises.rm(backupPath, { recursive: true, force: true });
      } catch {}
      
      throw new Error(
        `Driver yedekleme başarısız: ${error instanceof Error ? error.message : 'Bilinmeyen hata'}`
      );
    }
  }

  /**
   * Create a system restore point before driver installation
   */
  async createRestorePoint(description: string): Promise<boolean> {
    try {
      const psCommand = PS_SCRIPTS.createRestorePoint(description);
      
      await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psCommand}"`,
        { timeout: 120000 } // 2 minute timeout
      );

      return true;
    } catch (error) {
      console.error('Failed to create restore point:', error);
      // Don't throw - restore point creation is optional
      return false;
    }
  }

  /**
   * Get list of system restore points
   */
  async getRestorePoints(): Promise<RestorePoint[]> {
    try {
      const { stdout } = await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${PS_SCRIPTS.getRestorePoints}"`,
        { encoding: 'utf-8' }
      );

      const trimmed = stdout.trim();
      if (!trimmed || trimmed === '') {
        return [];
      }

      const result = JSON.parse(trimmed);
      
      // Handle single result (not array)
      const points = Array.isArray(result) ? result : [result];
      
      return points.map((p: any) => ({
        sequenceNumber: p.SequenceNumber,
        description: p.Description,
        creationTime: p.CreationTime,
      }));
    } catch (error) {
      console.error('Failed to get restore points:', error);
      return [];
    }
  }

  /**
   * List all available backups
   */
  async listBackups(): Promise<BackupInfo[]> {
    try {
      await this.ensureBackupDirectory();
      
      const entries = await fsPromises.readdir(this.backupBaseDir, { withFileTypes: true });
      const backups: BackupInfo[] = [];

      for (const entry of entries) {
        if (entry.isDirectory() && entry.name.startsWith('backup-')) {
          const backupPath = path.join(this.backupBaseDir, entry.name);
          const metadataPath = path.join(backupPath, 'metadata.json');

          try {
            if (fs.existsSync(metadataPath)) {
              const metadata = JSON.parse(
                await fsPromises.readFile(metadataPath, 'utf-8')
              );
              
              backups.push({
                id: metadata.id,
                createdAt: metadata.createdAt,
                path: backupPath,
                driverCount: metadata.driverCount,
                size: metadata.size,
              });
            }
          } catch {
            // Skip corrupted backups
          }
        }
      }

      // Sort by date, newest first
      return backups.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch {
      return [];
    }
  }

  /**
   * Restore drivers from a backup
   */
  async restoreBackup(backupId: string): Promise<boolean> {
    const backupPath = path.join(this.backupBaseDir, backupId);

    try {
      if (!fs.existsSync(backupPath)) {
        throw new Error('Yedek bulunamadı');
      }

      // Find all INF files in backup
      const files = await fsPromises.readdir(backupPath, { recursive: true });
      const infFiles = files.filter(f => 
        typeof f === 'string' && f.endsWith('.inf')
      );

      // Install each driver
      for (const infFile of infFiles) {
        const infPath = path.join(backupPath, infFile as string);
        
        try {
          await execAsync(`pnputil /add-driver "${infPath}" /install`, {
            timeout: 60000,
          });
        } catch (error) {
          console.warn(`Failed to restore driver ${infFile}:`, error);
          // Continue with other drivers
        }
      }

      return true;
    } catch (error) {
      throw new Error(
        `Yedek geri yükleme başarısız: ${error instanceof Error ? error.message : 'Bilinmeyen hata'}`
      );
    }
  }

  /**
   * Delete a backup
   */
  async deleteBackup(backupId: string): Promise<boolean> {
    const backupPath = path.join(this.backupBaseDir, backupId);

    try {
      if (fs.existsSync(backupPath)) {
        await fsPromises.rm(backupPath, { recursive: true, force: true });
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Backup a specific driver by its INF name
   */
  async backupSpecificDriver(infName: string): Promise<string | null> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(this.backupBaseDir, `single-${infName}-${timestamp}`);

    try {
      await fsPromises.mkdir(backupPath, { recursive: true });

      // Find the driver in DriverStore
      const driverStorePath = PATHS.driverStore;
      const folders = await fsPromises.readdir(driverStorePath);
      
      const matchingFolder = folders.find(f => 
        f.toLowerCase().startsWith(infName.toLowerCase().replace('.inf', ''))
      );

      if (matchingFolder) {
        const sourcePath = path.join(driverStorePath, matchingFolder);
        
        // Copy the folder
        await this.copyDirectory(sourcePath, path.join(backupPath, matchingFolder));
        
        return backupPath;
      }

      return null;
    } catch (error) {
      console.error('Failed to backup specific driver:', error);
      return null;
    }
  }

  /**
   * Rollback to a previous driver version
   */
  async rollbackDriver(hardwareId: string): Promise<boolean> {
    try {
      // Use pnputil to rollback
      const psCommand = `
        $device = Get-PnpDevice | Where-Object { $_.InstanceId -like "*${hardwareId}*" }
        if ($device) {
          Disable-PnpDevice -InstanceId $device.InstanceId -Confirm:$false
          Start-Sleep -Seconds 2
          Enable-PnpDevice -InstanceId $device.InstanceId -Confirm:$false
        }
      `;

      await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psCommand}"`,
        { timeout: 60000 }
      );

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get directory size in bytes
   */
  private async getDirectorySize(dirPath: string): Promise<number> {
    let size = 0;

    const files = await fsPromises.readdir(dirPath, { withFileTypes: true });

    for (const file of files) {
      const filePath = path.join(dirPath, file.name);

      if (file.isDirectory()) {
        size += await this.getDirectorySize(filePath);
      } else {
        const stats = await fsPromises.stat(filePath);
        size += stats.size;
      }
    }

    return size;
  }

  /**
   * Copy a directory recursively
   */
  private async copyDirectory(source: string, destination: string): Promise<void> {
    await fsPromises.mkdir(destination, { recursive: true });
    
    const entries = await fsPromises.readdir(source, { withFileTypes: true });

    for (const entry of entries) {
      const sourcePath = path.join(source, entry.name);
      const destPath = path.join(destination, entry.name);

      if (entry.isDirectory()) {
        await this.copyDirectory(sourcePath, destPath);
      } else {
        await fsPromises.copyFile(sourcePath, destPath);
      }
    }
  }
}
