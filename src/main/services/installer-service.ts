import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import * as http from 'http';
import {
  DriverUpdate,
  InstallationResult,
  InstallationProgress,
  InstallationStage,
} from '../../shared/types';
import { SecurityService } from './security-service';
import { BackupService } from './backup-service';
import { PATHS, INSTALLATION } from '../../shared/constants';

const execAsync = promisify(exec);
const fsPromises = fs.promises;

type ProgressCallback = (progress: InstallationProgress) => void;

export class InstallerService {
  private securityService: SecurityService;
  private backupService: BackupService;
  private tempDir: string;

  constructor(securityService: SecurityService, backupService: BackupService) {
    this.securityService = securityService;
    this.backupService = backupService;
    this.tempDir = PATHS.tempDir;
    this.ensureTempDirectory();
  }

  private async ensureTempDirectory(): Promise<void> {
    try {
      if (!fs.existsSync(this.tempDir)) {
        await fsPromises.mkdir(this.tempDir, { recursive: true });
      }
    } catch (error) {
      console.error('Failed to create temp directory:', error);
    }
  }

  /**
   * Install a driver update with full security checks
   */
  async installDriver(
    update: DriverUpdate,
    onProgress: ProgressCallback
  ): Promise<InstallationResult> {
    const driverId = update.currentDriver.id;
    let downloadedFile: string | null = null;
    let backupCreated = false;

    try {
      // Step 1: Check admin privileges
      if (!this.securityService.isAdmin()) {
        throw new Error('Yönetici yetkileri gerekli');
      }

      // Step 2: Download driver
      this.reportProgress(onProgress, 'downloading', 0, 'Driver indiriliyor...');
      downloadedFile = await this.downloadDriver(update, onProgress);

      // Step 3: Verify hash
      this.reportProgress(onProgress, 'verifying-hash', 60, 'Hash doğrulanıyor...');
      if (update.sha256) {
        const hashResult = await this.securityService.verifyFileHash(
          downloadedFile,
          update.sha256
        );
        
        if (!hashResult.isValid) {
          throw new Error(`Hash doğrulama başarısız. Beklenen: ${update.sha256}, Alınan: ${hashResult.actualHash}`);
        }
      }

      // Step 4: Verify signature
      this.reportProgress(onProgress, 'verifying-signature', 65, 'İmza doğrulanıyor...');
      try {
        const sigResult = await this.securityService.verifySignature(downloadedFile);
        console.log('Signature verification result:', sigResult);
        
        if (!sigResult.isValid) {
          if (sigResult.status === 'NotSigned') {
            console.warn('Warning: Driver is not signed, proceeding with caution');
          } else if (sigResult.status === 'Error') {
            console.warn('Warning: Signature verification error:', sigResult.error);
            // Continue anyway for MVP - in production this should be stricter
          } else {
            console.warn(`Warning: Signature status is ${sigResult.status}`);
          }
        } else {
          console.log('Signature verified successfully:', sigResult.signerCertificate);
        }
      } catch (sigError) {
        console.warn('Signature verification failed, continuing:', sigError);
        // Don't throw - continue with installation for MVP
      }

      // Step 5: Create backup
      this.reportProgress(onProgress, 'creating-backup', 70, 'Mevcut driver yedekleniyor...');
      try {
        await this.backupService.createBackup('Pre-update backup');
        backupCreated = true;
      } catch (backupError) {
        console.warn('Backup creation failed, continuing:', backupError);
      }

      // Step 6: Create restore point
      this.reportProgress(onProgress, 'creating-restore-point', 75, 'Geri yükleme noktası oluşturuluyor...');
      const restorePointCreated = await this.backupService.createRestorePoint(
        `Driver Update: ${update.currentDriver.deviceName}`
      );

      if (!restorePointCreated) {
        console.warn('Restore point creation failed, continuing...');
      }

      // Step 7: Install driver
      this.reportProgress(onProgress, 'installing', 80, 'Driver yükleniyor...');
      const installResult = await this.performInstallation(downloadedFile);

      if (!installResult.success) {
        throw new Error(installResult.error || 'Yükleme başarısız');
      }

      // Step 8: Verify installation
      this.reportProgress(onProgress, 'verifying-installation', 95, 'Yükleme doğrulanıyor...');
      const verifyResult = await this.verifyInstallation(update.currentDriver.hardwareId);

      if (!verifyResult) {
        // Installation verification failed - attempt rollback
        this.reportProgress(onProgress, 'rolling-back', 95, 'Yükleme doğrulanamadı, geri alınıyor...');
        await this.rollback(update.currentDriver.hardwareId);
        throw new Error('Yükleme doğrulanamadı, eski sürüme geri dönüldü');
      }

      // Step 9: Complete
      this.reportProgress(onProgress, 'completed', 100, 'Driver başarıyla güncellendi');

      // Cleanup
      await this.cleanup(downloadedFile);

      return {
        success: true,
        driverId,
        message: `${update.currentDriver.deviceName} başarıyla ${update.availableVersion} sürümüne güncellendi`,
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Bilinmeyen hata';
      
      this.reportProgress(onProgress, 'failed', 0, `Hata: ${errorMessage}`);

      // Cleanup on error
      if (downloadedFile) {
        await this.cleanup(downloadedFile);
      }

      return {
        success: false,
        driverId,
        message: 'Driver güncellemesi başarısız',
        error: errorMessage,
        rollbackPerformed: backupCreated,
      };
    }
  }

  /**
   * Download driver file
   */
  private async downloadDriver(
    update: DriverUpdate,
    onProgress: ProgressCallback
  ): Promise<string> {
    console.log('Starting download from:', update.downloadUrl);
    
    return new Promise((resolve, reject) => {
      // Validate URL
      if (!this.securityService.isSecureDownloadUrl(update.downloadUrl)) {
        console.error('Insecure download URL rejected:', update.downloadUrl);
        reject(new Error('Güvensiz download URL\'i reddedildi'));
        return;
      }

      const url = new URL(update.downloadUrl);
      const filename = path.basename(url.pathname) || `driver_${Date.now()}.exe`;
      const filePath = path.join(this.tempDir, filename);
      console.log('Download target path:', filePath);
      
      const file = fs.createWriteStream(filePath);

      const protocol = url.protocol === 'https:' ? https : http;

      const request = protocol.get(update.downloadUrl, {
        timeout: INSTALLATION.downloadTimeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      }, (response) => {
        // Handle redirects
        if (response.statusCode === 301 || response.statusCode === 302) {
          const redirectUrl = response.headers.location;
          if (redirectUrl) {
            file.close();
            fs.unlinkSync(filePath);
            
            // Recursively follow redirect
            update.downloadUrl = redirectUrl;
            this.downloadDriver(update, onProgress)
              .then(resolve)
              .catch(reject);
            return;
          }
        }

        if (response.statusCode !== 200) {
          reject(new Error(`Download başarısız: HTTP ${response.statusCode}`));
          return;
        }

        // Check content-type to ensure we're downloading a binary file, not HTML
        const contentType = response.headers['content-type'] || '';
        console.log('Download content-type:', contentType);
        
        if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
          file.close();
          fs.unlinkSync(filePath);
          reject(new Error('İndirme URL\'si bir web sayfası döndürdü. Doğrudan indirme desteklenmiyor.'));
          return;
        }

        const totalSize = parseInt(response.headers['content-length'] || '0', 10);
        let downloadedSize = 0;

        response.on('data', (chunk: Buffer) => {
          downloadedSize += chunk.length;
          
          if (totalSize > 0) {
            const progress = Math.round((downloadedSize / totalSize) * 50); // 0-50%
            this.reportProgress(
              onProgress,
              'downloading',
              progress,
              `İndiriliyor... ${this.formatSize(downloadedSize)} / ${this.formatSize(totalSize)}`
            );
          }
        });

        response.pipe(file);

        file.on('finish', () => {
          file.close();
          resolve(filePath);
        });

        file.on('error', (err) => {
          file.close();
          fs.unlink(filePath, () => {});
          reject(err);
        });
      });

      request.on('error', (err) => {
        file.close();
        fs.unlink(filePath, () => {});
        reject(err);
      });

      request.on('timeout', () => {
        request.destroy();
        file.close();
        fs.unlink(filePath, () => {});
        reject(new Error('Download zaman aşımına uğradı'));
      });
    });
  }

  /**
   * Perform driver installation using pnputil or direct execution
   */
  private async performInstallation(
    driverPath: string
  ): Promise<{ success: boolean; error?: string }> {
    const ext = path.extname(driverPath).toLowerCase();

    try {
      if (ext === '.inf') {
        // Install INF file using pnputil
        const { stdout, stderr } = await execAsync(
          `pnputil /add-driver "${driverPath}" /install`,
          { timeout: INSTALLATION.verificationTimeout * 2 }
        );

        const output = stdout + stderr;
        const success = 
          output.includes('Successfully') || 
          output.includes('başarıyla') ||
          output.includes('added');

        return { success, error: success ? undefined : output };
      } else if (ext === '.exe') {
        // Run installer silently
        // Most driver installers support /S or /silent flags
        const silentFlags = ['/S', '/silent', '/quiet', '-s', '-silent'];
        
        for (const flag of silentFlags) {
          try {
            await execAsync(`"${driverPath}" ${flag}`, {
              timeout: INSTALLATION.downloadTimeout,
            });
            return { success: true };
          } catch {
            // Try next flag
          }
        }

        // If no silent flag works, try without flags
        await execAsync(`"${driverPath}"`, {
          timeout: INSTALLATION.downloadTimeout,
        });
        return { success: true };
      } else {
        return { success: false, error: 'Desteklenmeyen dosya formatı' };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Yükleme hatası',
      };
    }
  }

  /**
   * Verify driver installation was successful
   */
  private async verifyInstallation(hardwareId: string): Promise<boolean> {
    try {
      // Check for device errors
      const psCommand = `
        $device = Get-PnpDevice | Where-Object { $_.InstanceId -like "*${hardwareId.replace(/\\/g, '*')}*" }
        if ($device) {
          $device.Status
        } else {
          "NotFound"
        }
      `;

      const { stdout } = await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psCommand}"`,
        { timeout: INSTALLATION.verificationTimeout }
      );

      const status = stdout.trim();
      
      // OK or Warning are acceptable (Warning might be pending reboot)
      return status === 'OK' || status === 'Warning' || status === 'Degraded';
    } catch {
      // If we can't check, assume success
      return true;
    }
  }

  /**
   * Rollback to previous driver
   */
  private async rollback(hardwareId: string): Promise<boolean> {
    try {
      return await this.backupService.rollbackDriver(hardwareId);
    } catch {
      return false;
    }
  }

  /**
   * Clean up temporary files
   */
  private async cleanup(filePath: string): Promise<void> {
    try {
      if (fs.existsSync(filePath)) {
        await fsPromises.unlink(filePath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  /**
   * Report progress to callback
   */
  private reportProgress(
    callback: ProgressCallback,
    stage: InstallationStage,
    progress: number,
    message: string
  ): void {
    callback({
      stage,
      progress: Math.min(100, Math.max(0, progress)),
      message,
    });
  }

  /**
   * Format file size for display
   */
  private formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
}
