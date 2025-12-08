import { exec } from 'child_process';
import { promisify } from 'util';
import { Driver, DriverCategory, DriverStoreEntry, ParsedHardwareId } from '../../shared/types';
import { VENDORS, DEVICE_CLASSES, PS_SCRIPTS } from '../../shared/constants';

const execAsync = promisify(exec);

export class DriverScanner {
  /**
   * Scan all drivers installed on the system using WMI
   */
  async scanAllDrivers(): Promise<Driver[]> {
    console.log('DriverScanner: Starting driver scan...');
    try {
      const { stdout, stderr } = await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${PS_SCRIPTS.getDrivers}"`,
        {
          encoding: 'utf-8',
          maxBuffer: 10 * 1024 * 1024, // 10MB buffer
        }
      );

      if (stderr) {
        console.error('DriverScanner stderr:', stderr);
      }

      const trimmed = stdout.trim();
      console.log('DriverScanner: Raw output length:', trimmed.length);
      
      if (!trimmed) {
        console.log('DriverScanner: No output received');
        return [];
      }

      const rawDrivers = JSON.parse(trimmed);
      const driversArray = Array.isArray(rawDrivers) ? rawDrivers : [rawDrivers];
      console.log('DriverScanner: Found', driversArray.length, 'raw drivers');

      const mappedDrivers = driversArray
        .filter((d: any) => d.DeviceName && d.HardwareID)
        .map((d: any, index: number) => this.mapToDriver(d, index))
        .sort((a, b) => a.deviceName.localeCompare(b.deviceName));
      
      // Remove duplicates based on deviceName + version + hardwareId
      const uniqueDrivers = this.removeDuplicates(mappedDrivers);
      
      console.log('DriverScanner: Returning', uniqueDrivers.length, 'unique drivers (filtered from', mappedDrivers.length, ')');
      return uniqueDrivers;
    } catch (error) {
      console.error('DriverScanner: Error scanning drivers:', error);
      throw new Error('Sürücüler taranırken hata oluştu');
    }
  }

  /**
   * Get detailed information about a specific driver
   */
  async getDriverDetails(hardwareId: string): Promise<Driver | null> {
    try {
      const psCommand = `
        Get-WmiObject Win32_PnPSignedDriver | 
        Where-Object { $_.HardwareID -eq "${hardwareId}" } |
        Select-Object DeviceName, DriverVersion, Manufacturer, HardwareID, DriverDate, DeviceClass, IsSigned, InfName, DriverProviderName, Description |
        ConvertTo-Json
      `;

      const { stdout } = await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psCommand}"`,
        { encoding: 'utf-8' }
      );

      const trimmed = stdout.trim();
      if (!trimmed) {
        return null;
      }

      const rawDriver = JSON.parse(trimmed);
      return this.mapToDriver(rawDriver);
    } catch {
      return null;
    }
  }

  /**
   * Get GPU information
   */
  async getGPUDrivers(): Promise<Driver[]> {
    try {
      const { stdout } = await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${PS_SCRIPTS.getGPU}"`,
        { encoding: 'utf-8' }
      );

      const trimmed = stdout.trim();
      if (!trimmed) {
        return [];
      }

      const gpus = JSON.parse(trimmed);
      const gpuArray = Array.isArray(gpus) ? gpus : [gpus];

      return gpuArray.map((gpu: any) => ({
        id: gpu.PNPDeviceID || `gpu-${Date.now()}`,
        deviceName: gpu.Name || 'Unknown GPU',
        manufacturer: this.extractManufacturer(gpu.Name || ''),
        hardwareId: gpu.PNPDeviceID || '',
        version: gpu.DriverVersion || 'Unknown',
        date: gpu.DriverDate ? this.parseWmiDate(gpu.DriverDate) : '',
        deviceClass: 'gpu' as DriverCategory,
        isSigned: true,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Parse hardware ID to extract vendor and device IDs
   */
  parseHardwareId(hwid: string): ParsedHardwareId | null {
    if (!hwid) return null;

    // Pattern: PCI\VEN_XXXX&DEV_XXXX&SUBSYS_XXXXXXXX&REV_XX
    const match = hwid.match(
      /VEN_([0-9A-F]{4})&DEV_([0-9A-F]{4})(?:&SUBSYS_([0-9A-F]{8}))?(?:&REV_([0-9A-F]{2}))?/i
    );

    if (match) {
      return {
        vendorId: match[1].toUpperCase(),
        deviceId: match[2].toUpperCase(),
        subsystemId: match[3]?.toUpperCase(),
        revision: match[4]?.toUpperCase(),
        fullId: `${match[1]}_${match[2]}`.toUpperCase(),
      };
    }

    // USB device pattern: USB\VID_XXXX&PID_XXXX
    const usbMatch = hwid.match(/VID_([0-9A-F]{4})&PID_([0-9A-F]{4})/i);
    if (usbMatch) {
      return {
        vendorId: usbMatch[1].toUpperCase(),
        deviceId: usbMatch[2].toUpperCase(),
        fullId: `${usbMatch[1]}_${usbMatch[2]}`.toUpperCase(),
      };
    }

    return null;
  }

  /**
   * Get vendor name from vendor ID
   */
  getVendorName(vendorId: string): string {
    const vendor = VENDORS[vendorId.toUpperCase()];
    return vendor?.name || 'Unknown';
  }

  /**
   * Determine device category from device class GUID
   */
  private determineCategory(deviceClass: string): DriverCategory {
    if (!deviceClass) return 'other';

    // Check by GUID
    const category = DEVICE_CLASSES[deviceClass.toLowerCase()];
    if (category) {
      return category as DriverCategory;
    }

    // Check by class name
    const classLower = deviceClass.toLowerCase();
    if (classLower.includes('display') || classLower.includes('video')) return 'gpu';
    if (classLower.includes('audio') || classLower.includes('sound')) return 'audio';
    if (classLower.includes('net')) return 'network';
    if (classLower.includes('usb')) return 'usb';
    if (classLower.includes('disk') || classLower.includes('storage')) return 'storage';
    if (classLower.includes('system') || classLower.includes('processor')) return 'chipset';

    return 'other';
  }

  /**
   * Map raw WMI driver data to Driver interface
   */
  private mapToDriver(raw: any, index: number = 0): Driver {
    const hwid = raw.HardwareID || '';
    const parsed = this.parseHardwareId(hwid);

    return {
      id: `driver-${index}-${hwid || Date.now().toString()}`,
      deviceName: raw.DeviceName || 'Unknown Device',
      manufacturer: raw.Manufacturer || (parsed ? this.getVendorName(parsed.vendorId) : 'Unknown'),
      hardwareId: hwid,
      version: raw.DriverVersion || 'Unknown',
      date: raw.DriverDate ? this.parseWmiDate(raw.DriverDate) : '',
      deviceClass: this.determineCategory(raw.DeviceClass || ''),
      isSigned: raw.IsSigned === true || raw.IsSigned === 'True',
      infName: raw.InfName,
    };
  }

  /**
   * Parse WMI date format to ISO string
   */
  private parseWmiDate(wmiDate: string): string {
    if (!wmiDate) return '';

    // WMI date format: yyyyMMddHHmmss.ffffff+ZZZ
    const match = wmiDate.match(/^(\d{4})(\d{2})(\d{2})/);
    if (match) {
      return `${match[1]}-${match[2]}-${match[3]}`;
    }

    return wmiDate;
  }

  /**
   * Extract manufacturer name from device name
   */
  private extractManufacturer(deviceName: string): string {
    const nameLower = deviceName.toLowerCase();
    
    if (nameLower.includes('nvidia') || nameLower.includes('geforce')) return 'NVIDIA';
    if (nameLower.includes('amd') || nameLower.includes('radeon')) return 'AMD';
    if (nameLower.includes('intel')) return 'Intel';
    if (nameLower.includes('realtek')) return 'Realtek';
    if (nameLower.includes('qualcomm') || nameLower.includes('atheros')) return 'Qualcomm';
    if (nameLower.includes('broadcom')) return 'Broadcom';

    return 'Unknown';
  }

  /**
   * Get drivers grouped by category
   */
  async getDriversByCategory(): Promise<Record<DriverCategory, Driver[]>> {
    const drivers = await this.scanAllDrivers();
    
    const grouped: Record<DriverCategory, Driver[]> = {
      gpu: [],
      cpu: [],
      audio: [],
      network: [],
      usb: [],
      storage: [],
      chipset: [],
      other: [],
    };

    for (const driver of drivers) {
      grouped[driver.deviceClass].push(driver);
    }

    return grouped;
  }

  /**
   * Check if any devices have errors
   */
  async getDevicesWithErrors(): Promise<any[]> {
    try {
      const { stdout } = await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${PS_SCRIPTS.checkDeviceErrors}"`,
        { encoding: 'utf-8' }
      );

      const trimmed = stdout.trim();
      if (!trimmed) {
        return [];
      }

      const errors = JSON.parse(trimmed);
      return Array.isArray(errors) ? errors : [errors];
    } catch {
      return [];
    }
  }

  /**
   * Remove duplicate drivers based on deviceName + version + hardwareId
   */
  private removeDuplicates(drivers: Driver[]): Driver[] {
    const seen = new Map<string, Driver>();
    
    for (const driver of drivers) {
      // Create a unique key based on device name, version, and hardware ID
      const key = `${driver.deviceName.toLowerCase().trim()}|${driver.version}|${driver.hardwareId}`;
      
      // Also check for duplicates with just name and version (some may have slightly different hardware IDs)
      const nameVersionKey = `${driver.deviceName.toLowerCase().trim()}|${driver.version}`;
      
      // If we haven't seen this exact driver, add it
      if (!seen.has(key) && !seen.has(nameVersionKey)) {
        seen.set(key, driver);
        seen.set(nameVersionKey, driver);
      }
    }
    
    // Return unique drivers (get unique values from the map)
    const uniqueDrivers: Driver[] = [];
    const addedKeys = new Set<string>();
    
    for (const driver of drivers) {
      const key = `${driver.deviceName.toLowerCase().trim()}|${driver.version}|${driver.hardwareId}`;
      if (!addedKeys.has(key)) {
        const savedDriver = seen.get(key);
        if (savedDriver) {
          uniqueDrivers.push(savedDriver);
          addedKeys.add(key);
        }
      }
    }
    
    return uniqueDrivers;
  }

  /**
   * Scan Driver Store using DISM (requires admin)
   * This returns ALL drivers in the store, including old/unused versions
   */
  async scanDriverStore(): Promise<DriverStoreEntry[]> {
    console.log('DriverScanner: Starting Driver Store scan with DISM...');
    try {
      // Use DISM to get all drivers - requires admin
      const { stdout, stderr } = await execAsync(
        'dism /online /get-drivers /all',
        {
          encoding: 'utf-8',
          maxBuffer: 20 * 1024 * 1024, // 20MB buffer for large output
          timeout: 60000, // 1 minute timeout
        }
      );

      if (stderr && !stderr.includes('successfully')) {
        console.error('DriverScanner DISM stderr:', stderr);
      }

      const entries = this.parseDismOutput(stdout);
      console.log('DriverScanner: Found', entries.length, 'drivers in Driver Store');
      return entries;
    } catch (error) {
      console.error('DriverScanner: Error scanning Driver Store:', error);
      // Check if it's an admin error
      if (error instanceof Error && error.message.includes('740')) {
        throw new Error('Driver Store taraması için yönetici yetkileri gerekli');
      }
      throw new Error('Driver Store taranırken hata oluştu');
    }
  }

  /**
   * Parse DISM output to extract driver information
   */
  private parseDismOutput(output: string): DriverStoreEntry[] {
    const entries: DriverStoreEntry[] = [];
    const lines = output.split('\n');
    
    let currentDriver: Partial<DriverStoreEntry> | null = null;
    
    for (const line of lines) {
      const trimmedLine = line.trim();
      
      // New driver entry starts with "Published Name"
      if (trimmedLine.startsWith('Published Name') || trimmedLine.startsWith('Yayınlanan Ad')) {
        // Save previous driver if exists
        if (currentDriver && currentDriver.infName) {
          entries.push(this.finalizeDriverStoreEntry(currentDriver));
        }
        currentDriver = {
          id: `store-${entries.length}`,
          isInbox: false,
        };
        const value = this.extractDismValue(trimmedLine);
        if (value) currentDriver.infName = value;
      }
      else if (currentDriver) {
        if (trimmedLine.startsWith('Original File Name') || trimmedLine.startsWith('Özgün Dosya Adı')) {
          // We already have infName from Published Name
        }
        else if (trimmedLine.startsWith('Inbox') || trimmedLine.startsWith('Gelen Kutusu')) {
          const value = this.extractDismValue(trimmedLine);
          currentDriver.isInbox = value?.toLowerCase() === 'yes' || value?.toLowerCase() === 'evet';
        }
        else if (trimmedLine.startsWith('Class Name') || trimmedLine.startsWith('Sınıf Adı')) {
          currentDriver.className = this.extractDismValue(trimmedLine) || 'Unknown';
        }
        else if (trimmedLine.startsWith('Provider Name') || trimmedLine.startsWith('Sağlayıcı Adı')) {
          currentDriver.provider = this.extractDismValue(trimmedLine) || 'Unknown';
        }
        else if (trimmedLine.startsWith('Date') || trimmedLine.startsWith('Tarih')) {
          currentDriver.date = this.extractDismValue(trimmedLine) || '';
        }
        else if (trimmedLine.startsWith('Version') || trimmedLine.startsWith('Sürüm')) {
          currentDriver.version = this.extractDismValue(trimmedLine) || '';
        }
      }
    }
    
    // Don't forget the last driver
    if (currentDriver && currentDriver.infName) {
      entries.push(this.finalizeDriverStoreEntry(currentDriver));
    }
    
    // Sort by provider name, then by class
    return entries.sort((a, b) => {
      const providerCompare = a.provider.localeCompare(b.provider);
      if (providerCompare !== 0) return providerCompare;
      return a.className.localeCompare(b.className);
    });
  }

  /**
   * Extract value from DISM line (after the colon)
   */
  private extractDismValue(line: string): string | null {
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) return null;
    return line.substring(colonIndex + 1).trim();
  }

  /**
   * Finalize a driver store entry with defaults
   */
  private finalizeDriverStoreEntry(partial: Partial<DriverStoreEntry>): DriverStoreEntry {
    return {
      id: partial.id || `store-${Date.now()}`,
      infName: partial.infName || 'unknown.inf',
      className: partial.className || 'Unknown',
      provider: partial.provider || 'Unknown',
      date: partial.date || '',
      version: partial.version || '',
      isInbox: partial.isInbox || false,
    };
  }

  /**
   * Get Driver Store statistics
   */
  async getDriverStoreStats(): Promise<{
    total: number;
    inbox: number;
    thirdParty: number;
    byProvider: Record<string, number>;
    byClass: Record<string, number>;
  }> {
    const entries = await this.scanDriverStore();
    
    const stats = {
      total: entries.length,
      inbox: entries.filter(e => e.isInbox).length,
      thirdParty: entries.filter(e => !e.isInbox).length,
      byProvider: {} as Record<string, number>,
      byClass: {} as Record<string, number>,
    };
    
    for (const entry of entries) {
      stats.byProvider[entry.provider] = (stats.byProvider[entry.provider] || 0) + 1;
      stats.byClass[entry.className] = (stats.byClass[entry.className] || 0) + 1;
    }
    
    return stats;
  }
}
