import { exec } from 'child_process';
import { promisify } from 'util';
import { Driver, DriverCategory, ParsedHardwareId } from '../../shared/types';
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
      
      console.log('DriverScanner: Returning', mappedDrivers.length, 'mapped drivers');
      return mappedDrivers;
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
}
