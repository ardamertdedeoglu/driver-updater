/**
 * Windows Update Service
 * Checks for driver updates available through Windows Update
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import { app } from 'electron';

const execAsync = promisify(exec);

export interface WindowsDriverUpdate {
  updateId: string;
  title: string;
  description: string;
  driverClass: string;
  driverManufacturer: string;
  driverModel: string;
  driverProvider: string;
  driverVerDate: string;
  isMandatory: boolean;
  isDownloaded: boolean;
  maxDownloadSize: number;
  version: string;
}

export interface WindowsUpdateResult {
  success: boolean;
  updates: WindowsDriverUpdate[];
  error?: string;
}

export class WindowsUpdateService {
  private scriptsPath: string;

  constructor() {
    // In development, scripts are in src/main/scripts
    // In production, they're in resources/scripts
    if (app.isPackaged) {
      this.scriptsPath = path.join(process.resourcesPath, 'scripts');
    } else {
      // In dev mode, __dirname is dist/ so we need to go up and into src/main/scripts
      this.scriptsPath = path.join(app.getAppPath(), 'src', 'main', 'scripts');
    }
    console.log('WindowsUpdateService: Scripts path:', this.scriptsPath);
  }

  /**
   * Get the path to a PowerShell script
   */
  private getScriptPath(scriptName: string): string {
    return path.join(this.scriptsPath, scriptName);
  }

  /**
   * Run a PowerShell script file
   */
  private async runScript(scriptName: string, args: string[] = []): Promise<string> {
    const scriptPath = this.getScriptPath(scriptName);
    const argsStr = args.length > 0 ? ' ' + args.join(' ') : '';
    
    const command = `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"${argsStr}`;
    
    console.log(`Running script: ${scriptName} from ${scriptPath}`);
    
    const { stdout, stderr } = await execAsync(command, {
      encoding: 'utf-8',
      timeout: 120000, // 2 minutes default timeout
      maxBuffer: 10 * 1024 * 1024, // 10MB
    });

    if (stderr && !stderr.includes('WARNING')) {
      console.warn('Script stderr:', stderr);
    }

    return stdout;
  }

  /**
   * Check for available driver updates via Windows Update
   */
  async checkForDriverUpdates(): Promise<WindowsUpdateResult> {
    console.log('WindowsUpdate: Checking for driver updates...');

    try {
      const stdout = await this.runScript('get-windows-updates.ps1');
      
      const trimmed = stdout.trim();
      if (!trimmed) {
        return { success: true, updates: [] };
      }

      const result = JSON.parse(trimmed);
      
      if (!result.Success) {
        console.error('WindowsUpdate: Script returned error:', result.Error);
        return {
          success: false,
          updates: [],
          error: result.Error || 'Failed to check for updates',
        };
      }

      const updates: WindowsDriverUpdate[] = (result.Drivers || []).map((driver: any) => ({
        updateId: driver.UpdateId || '',
        title: driver.Title || '',
        description: driver.Description || '',
        driverClass: driver.DriverClass || '',
        driverManufacturer: driver.DriverManufacturer || '',
        driverModel: driver.DriverModel || '',
        driverProvider: driver.DriverProvider || '',
        driverVerDate: driver.DriverVerDate || '',
        isMandatory: driver.IsMandatory || false,
        isDownloaded: driver.IsDownloaded || false,
        maxDownloadSize: driver.MaxDownloadSize || 0,
        version: this.extractVersion(driver.Title),
      }));

      console.log(`WindowsUpdate: Found ${updates.length} driver update(s)`);
      
      return {
        success: true,
        updates,
      };
    } catch (error) {
      console.error('WindowsUpdate: Error checking for updates:', error);
      return {
        success: false,
        updates: [],
        error: error instanceof Error ? error.message : 'Failed to check Windows Update',
      };
    }
  }

  /**
   * Extract version from update title
   */
  private extractVersion(title: string): string {
    if (!title) return '';
    
    // Try to find version in parentheses like "(1.0.17.0)"
    const versionMatch = title.match(/\((\d+\.\d+[\.\d]*)\)/);
    if (versionMatch) {
      return versionMatch[1];
    }
    
    return '';
  }

  /**
   * Install a specific Windows Update
   */
  async installUpdate(updateId: string): Promise<{ success: boolean; rebootRequired?: boolean; error?: string }> {
    console.log(`WindowsUpdate: Installing update ${updateId}...`);
    
    try {
      const stdout = await this.runScript('install-update.ps1', [`-UpdateId "${updateId}"`]);
      
      const result = JSON.parse(stdout.trim());
      
      if (result.Success) {
        console.log(`WindowsUpdate: Successfully installed ${updateId}`);
        if (result.RebootRequired) {
          console.log('WindowsUpdate: Reboot required');
        }
      }
      
      return {
        success: result.Success,
        rebootRequired: result.RebootRequired,
        error: result.Error,
      };
    } catch (error) {
      console.error('WindowsUpdate: Installation failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Installation failed',
      };
    }
  }

  /**
   * Install all pending driver updates
   */
  async installAllDriverUpdates(): Promise<{ success: boolean; installed: number; failed: number; rebootRequired?: boolean; error?: string }> {
    console.log('WindowsUpdate: Installing all driver updates...');
    
    try {
      // Increase timeout for bulk installation
      const scriptPath = this.getScriptPath('install-all-updates.ps1');
      const command = `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`;
      
      const { stdout } = await execAsync(command, {
        encoding: 'utf-8',
        timeout: 1800000, // 30 minutes for all updates
        maxBuffer: 10 * 1024 * 1024,
      });

      const result = JSON.parse(stdout.trim());
      
      console.log(`WindowsUpdate: Installed ${result.Installed}, Failed ${result.Failed}`);
      
      return {
        success: result.Success,
        installed: result.Installed || 0,
        failed: result.Failed || 0,
        rebootRequired: result.RebootRequired,
        error: result.Error,
      };
    } catch (error) {
      console.error('WindowsUpdate: Bulk installation failed:', error);
      return {
        success: false,
        installed: 0,
        failed: 0,
        error: error instanceof Error ? error.message : 'Installation failed',
      };
    }
  }

  /**
   * Get Windows Update history for drivers
   */
  async getDriverUpdateHistory(): Promise<any[]> {
    try {
      const stdout = await this.runScript('get-update-history.ps1');
      
      const trimmed = stdout.trim();
      if (!trimmed || trimmed === '[]') {
        return [];
      }

      const history = JSON.parse(trimmed);
      return Array.isArray(history) ? history : [history];
    } catch (error) {
      console.error('WindowsUpdate: Error getting history:', error);
      return [];
    }
  }
}
