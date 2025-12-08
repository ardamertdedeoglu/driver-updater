/**
 * Runtime Updates Service
 * Checks for updates to common runtimes and frameworks
 * like Java, .NET, Visual C++ Redistributables, DirectX, etc.
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import { app } from 'electron';

const execAsync = promisify(exec);

export interface RuntimeInfo {
  id: string;
  name: string;
  category: 'java' | 'dotnet' | 'vcredist' | 'directx' | 'xna' | 'other';
  currentVersion: string;
  installedPath?: string;
  is64Bit: boolean;
}

export interface RuntimeUpdate {
  id: string;
  name: string;
  category: 'java' | 'dotnet' | 'vcredist' | 'directx' | 'xna' | 'other';
  currentVersion: string;
  availableVersion: string;
  downloadUrl: string;
  fileSize: number;
  releaseDate: string;
  description: string;
  is64Bit: boolean;
  icon: string;
}

export interface RuntimeScanResult {
  installed: RuntimeInfo[];
  updates: RuntimeUpdate[];
}

export class RuntimeUpdatesService {
  private scriptsPath: string;

  constructor() {
    if (app.isPackaged) {
      this.scriptsPath = path.join(process.resourcesPath, 'scripts');
    } else {
      this.scriptsPath = path.join(app.getAppPath(), 'src', 'main', 'scripts');
    }
  }

  private getScriptPath(scriptName: string): string {
    return path.join(this.scriptsPath, scriptName);
  }

  private async runScript(scriptName: string): Promise<string> {
    const scriptPath = this.getScriptPath(scriptName);
    const command = `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`;
    
    try {
      const { stdout } = await execAsync(command, {
        encoding: 'utf-8',
        timeout: 60000,
        maxBuffer: 5 * 1024 * 1024,
      });
      return stdout;
    } catch (error) {
      console.error(`Error running script ${scriptName}:`, error);
      return '[]';
    }
  }

  /**
   * Scan for installed runtimes and check for updates
   */
  async scanAndCheckUpdates(): Promise<RuntimeScanResult> {
    console.log('RuntimeUpdates: Scanning installed runtimes...');
    
    const installed: RuntimeInfo[] = [];
    const updates: RuntimeUpdate[] = [];

    // Scan all runtimes in parallel
    const [javaInfo, dotnetInfo, vcredistInfo, xnaInfo] = await Promise.all([
      this.scanJava(),
      this.scanDotNet(),
      this.scanVCRedist(),
      this.scanXNA(),
    ]);

    installed.push(...javaInfo);
    installed.push(...dotnetInfo);
    installed.push(...vcredistInfo);
    installed.push(...xnaInfo);

    console.log(`RuntimeUpdates: Found ${installed.length} installed runtimes`);

    // Check for updates
    const updateChecks = await Promise.all([
      this.checkJavaUpdates(javaInfo),
      this.checkVCRedistUpdates(vcredistInfo),
      this.checkXNAUpdates(xnaInfo),
    ]);

    updateChecks.forEach(u => updates.push(...u));

    console.log(`RuntimeUpdates: Found ${updates.length} available updates`);

    return { installed, updates };
  }

  /**
   * Scan for installed Java versions
   */
  private async scanJava(): Promise<RuntimeInfo[]> {
    const results: RuntimeInfo[] = [];

    try {
      const stdout = await this.runScript('scan-java.ps1');
      const trimmed = stdout.trim();
      
      if (trimmed && trimmed !== '[]' && trimmed !== '') {
        const javaInstalls = JSON.parse(trimmed);
        const installs = Array.isArray(javaInstalls) ? javaInstalls : [javaInstalls];
        
        for (const install of installs) {
          if (install.Version) {
            results.push({
              id: `java-${install.Is64Bit ? 'x64' : 'x86'}-${install.Version}`,
              name: `Java ${install.Type} ${install.Is64Bit ? '64-bit' : '32-bit'}`,
              category: 'java',
              currentVersion: install.Version,
              installedPath: install.Path,
              is64Bit: install.Is64Bit,
            });
          }
        }
      }
    } catch (error) {
      console.error('Error scanning Java:', error);
    }

    return results;
  }

  /**
   * Scan for installed .NET versions
   */
  private async scanDotNet(): Promise<RuntimeInfo[]> {
    const results: RuntimeInfo[] = [];

    try {
      const stdout = await this.runScript('scan-dotnet.ps1');
      const trimmed = stdout.trim();
      
      if (trimmed && trimmed !== '[]' && trimmed !== '') {
        const dotnetInstalls = JSON.parse(trimmed);
        const installs = Array.isArray(dotnetInstalls) ? dotnetInstalls : [dotnetInstalls];
        
        for (const install of installs) {
          if (install.Version) {
            results.push({
              id: `dotnet-${install.Type}-${install.Version}`,
              name: install.Name,
              category: 'dotnet',
              currentVersion: install.Version,
              is64Bit: true,
            });
          }
        }
      }
    } catch (error) {
      console.error('Error scanning .NET:', error);
    }

    return results;
  }

  /**
   * Scan for Visual C++ Redistributables
   */
  private async scanVCRedist(): Promise<RuntimeInfo[]> {
    const results: RuntimeInfo[] = [];

    try {
      const stdout = await this.runScript('scan-vcredist.ps1');
      const trimmed = stdout.trim();
      
      if (trimmed && trimmed !== '[]' && trimmed !== '') {
        const vcInstalls = JSON.parse(trimmed);
        const installs = Array.isArray(vcInstalls) ? vcInstalls : [vcInstalls];
        
        // Deduplicate by year and architecture
        const seen = new Set<string>();
        for (const install of installs) {
          const key = `${install.Year}-${install.Is64Bit}`;
          if (!seen.has(key) && install.Version) {
            seen.add(key);
            results.push({
              id: `vcredist-${install.Year}-${install.Is64Bit ? 'x64' : 'x86'}`,
              name: `Visual C++ ${install.Year} Redistributable ${install.Is64Bit ? 'x64' : 'x86'}`,
              category: 'vcredist',
              currentVersion: install.Version,
              is64Bit: install.Is64Bit,
            });
          }
        }
      }
    } catch (error) {
      console.error('Error scanning VC++ Redistributables:', error);
    }

    return results;
  }

  /**
   * Scan for Microsoft XNA Framework
   */
  private async scanXNA(): Promise<RuntimeInfo[]> {
    const results: RuntimeInfo[] = [];

    try {
      const stdout = await this.runScript('scan-xna.ps1');
      const trimmed = stdout.trim();
      
      if (trimmed && trimmed !== '[]' && trimmed !== '') {
        const xnaInstalls = JSON.parse(trimmed);
        const installs = Array.isArray(xnaInstalls) ? xnaInstalls : [xnaInstalls];
        
        for (const install of installs) {
          if (install.Version) {
            results.push({
              id: `xna-${install.Version}`,
              name: install.Name || 'Microsoft XNA Framework',
              category: 'xna',
              currentVersion: install.Version,
              is64Bit: true,
            });
          }
        }
      }
    } catch (error) {
      console.error('Error scanning XNA:', error);
    }

    return results;
  }

  /**
   * Check for Java updates
   */
  private async checkJavaUpdates(installed: RuntimeInfo[]): Promise<RuntimeUpdate[]> {
    const updates: RuntimeUpdate[] = [];

    // Get latest Java version
    const latestVersion = {
      version: '21.0.2',
      downloadUrl64: 'https://www.oracle.com/java/technologies/downloads/#jdk21-windows',
      downloadUrl32: 'https://www.oracle.com/java/technologies/downloads/#jdk21-windows',
      fileSize: 160 * 1024 * 1024,
      releaseDate: '2024-01',
    };

    for (const java of installed) {
      if (java.category !== 'java') continue;
      
      if (this.isNewerVersion(latestVersion.version, java.currentVersion)) {
        updates.push({
          id: `java-update-${java.is64Bit ? 'x64' : 'x86'}`,
          name: `Java Runtime Environment ${java.is64Bit ? '64-bit' : '32-bit'}`,
          category: 'java',
          currentVersion: java.currentVersion,
          availableVersion: latestVersion.version,
          downloadUrl: java.is64Bit ? latestVersion.downloadUrl64 : latestVersion.downloadUrl32,
          fileSize: latestVersion.fileSize,
          releaseDate: latestVersion.releaseDate,
          description: 'Oracle Java Runtime Environment - Required for many applications and games',
          is64Bit: java.is64Bit,
          icon: '☕',
        });
      }
    }

    return updates;
  }

  /**
   * Check for Visual C++ Redistributable updates
   */
  private async checkVCRedistUpdates(installed: RuntimeInfo[]): Promise<RuntimeUpdate[]> {
    const updates: RuntimeUpdate[] = [];

    // Latest known VC++ 2015-2022 version
    const latestVCRedist = {
      version: '14.40.33810.0',
      releaseDate: '2024-06',
      downloadUrl64: 'https://aka.ms/vs/17/release/vc_redist.x64.exe',
      downloadUrl32: 'https://aka.ms/vs/17/release/vc_redist.x86.exe',
      fileSize: 25 * 1024 * 1024,
    };

    // Check for 2015-2022 redistributables
    for (const vc of installed) {
      if (vc.category !== 'vcredist') continue;
      if (!vc.id.includes('2022') && !vc.id.includes('2019') && !vc.id.includes('2017') && !vc.id.includes('2015')) continue;
      
      if (this.isNewerVersion(latestVCRedist.version, vc.currentVersion)) {
        updates.push({
          id: `vcredist-2022-${vc.is64Bit ? 'x64' : 'x86'}`,
          name: `Visual C++ 2015-2022 Redistributable ${vc.is64Bit ? 'x64' : 'x86'}`,
          category: 'vcredist',
          currentVersion: vc.currentVersion,
          availableVersion: latestVCRedist.version,
          downloadUrl: vc.is64Bit ? latestVCRedist.downloadUrl64 : latestVCRedist.downloadUrl32,
          fileSize: latestVCRedist.fileSize,
          releaseDate: latestVCRedist.releaseDate,
          description: 'Microsoft Visual C++ Redistributable - Required for many games and applications',
          is64Bit: vc.is64Bit,
          icon: '🔧',
        });
      }
    }

    return updates;
  }

  /**
   * Check for XNA updates
   */
  private async checkXNAUpdates(installed: RuntimeInfo[]): Promise<RuntimeUpdate[]> {
    const updates: RuntimeUpdate[] = [];

    // XNA 4.0 is the latest and final version
    const latestXNA = {
      version: '4.0.30901.0',
      releaseDate: '2010-09',
      downloadUrl: 'https://www.microsoft.com/en-us/download/details.aspx?id=20914',
      fileSize: 7 * 1024 * 1024,
    };

    for (const xna of installed) {
      if (xna.category !== 'xna') continue;
      
      if (this.isNewerVersion(latestXNA.version, xna.currentVersion)) {
        updates.push({
          id: 'xna-4.0-update',
          name: 'Microsoft XNA Framework Redistributable 4.0',
          category: 'xna',
          currentVersion: xna.currentVersion,
          availableVersion: latestXNA.version,
          downloadUrl: latestXNA.downloadUrl,
          fileSize: latestXNA.fileSize,
          releaseDate: latestXNA.releaseDate,
          description: 'Microsoft XNA Framework - Required for indie games made with XNA',
          is64Bit: true,
          icon: '🎮',
        });
        break;
      }
    }

    return updates;
  }

  /**
   * Compare version strings
   */
  private isNewerVersion(latest: string, current: string): boolean {
    const normalize = (v: string) => v.replace(/_/g, '.').split('.').map(n => parseInt(n) || 0);
    
    const latestParts = normalize(latest);
    const currentParts = normalize(current);
    
    for (let i = 0; i < Math.max(latestParts.length, currentParts.length); i++) {
      const l = latestParts[i] || 0;
      const c = currentParts[i] || 0;
      if (l > c) return true;
      if (l < c) return false;
    }
    
    return false;
  }

  /**
   * Download and install a runtime update
   */
  async installUpdate(update: RuntimeUpdate): Promise<{ success: boolean; error?: string }> {
    console.log(`RuntimeUpdates: Installing ${update.name}...`);
    
    // Open the download URL in browser
    try {
      await execAsync(`start "" "${update.downloadUrl}"`, { encoding: 'utf-8' });
      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Installation failed' 
      };
    }
  }
}
