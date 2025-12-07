import axios from 'axios';
import * as cheerio from 'cheerio';
import { ScrapedDriver } from '../../shared/types';

interface AmdDriverInfo {
  version: string;
  releaseDate: string;
  downloadUrl: string;
  isWhql: boolean;
}

export class AmdScraper {
  // AMD release notes page pattern for scraping version info
  private readonly RELEASE_NOTES_BASE = 'https://www.amd.com/en/resources/support-articles/release-notes';

  /**
   * Get latest Radeon Adrenalin driver by scraping the release notes page
   */
  async getLatestRadeonDriver(): Promise<ScrapedDriver | null> {
    try {
      // Try to get the latest version from AMD's release notes listing
      const result = await this.fetchLatestDriverVersion();
      
      if (result) {
        console.log(`AMD API: Found driver version ${result.version}`);
        return {
          deviceName: 'AMD Radeon Software Adrenalin',
          deviceId: 'RADEON_GENERIC',
          version: result.version,
          releaseDate: result.releaseDate,
          downloadUrl: result.downloadUrl,
          supportedOs: ['Windows 10', 'Windows 11'],
          isWhql: result.isWhql,
        };
      }

      // Fallback to known latest if scraping fails
      return this.getFallbackDriver();
    } catch (error) {
      console.error('AMD scraper error:', error);
      return this.getFallbackDriver();
    }
  }

  /**
   * Fetch the latest driver version from AMD's website
   */
  private async fetchLatestDriverVersion(): Promise<AmdDriverInfo | null> {
    try {
      // Try scraping the Radeon release notes page
      const response = await axios.get(
        'https://www.amd.com/en/support/downloads/drivers.html/graphics/radeon-rx/radeon-rx-7000-series.html',
        {
          timeout: 15000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
        }
      );

      const $ = cheerio.load(response.data);
      
      // Look for driver version in the page
      const versionMatch = response.data.match(/Adrenalin Edition\s+(\d+\.\d+\.\d+)/i);
      if (versionMatch) {
        const version = versionMatch[1];
        return {
          version,
          releaseDate: new Date().toISOString().split('T')[0],
          downloadUrl: this.buildDownloadUrl(version),
          isWhql: true,
        };
      }
    } catch (error) {
      console.log('AMD: Failed to fetch from download page, using fallback');
    }

    return null;
  }

  /**
   * Build AMD driver download URL based on version
   */
  private buildDownloadUrl(version: string): string {
    // AMD's download URL pattern (may vary)
    // Example: whql-amd-software-adrenalin-edition-24.12.1-win10-win11-dec-rdna.exe
    const versionParts = version.split('.');
    const year = versionParts[0];
    const month = versionParts[1];
    
    // Get month abbreviation
    const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const monthIndex = parseInt(month, 10) - 1;
    const monthAbbr = monthNames[monthIndex] || 'jan';

    return `https://drivers.amd.com/drivers/whql-amd-software-adrenalin-edition-${version}-win10-win11-${monthAbbr}-rdna.exe`;
  }

  /**
   * Fallback to known latest driver when scraping fails
   * This should be periodically updated
   */
  private getFallbackDriver(): ScrapedDriver {
    // Known latest AMD Adrenalin driver (as of December 2024)
    const version = '24.12.1';
    return {
      deviceName: 'AMD Radeon Software Adrenalin',
      deviceId: 'RADEON_GENERIC',
      version,
      releaseDate: '2024-12-05',
      downloadUrl: 'https://drivers.amd.com/drivers/whql-amd-software-adrenalin-edition-24.12.1-win10-win11-dec-rdna.exe',
      supportedOs: ['Windows 10', 'Windows 11'],
      isWhql: true,
    };
  }

  /**
   * Check if device is an AMD graphics device (not audio)
   */
  isGraphicsDevice(deviceName: string, deviceClass?: string): boolean {
    const lowerName = deviceName.toLowerCase();
    
    // Exclude audio devices - these don't use Adrenalin driver
    if (lowerName.includes('audio') || lowerName.includes('ses') || 
        lowerName.includes('sound') || lowerName.includes('hdmi audio')) {
      return false;
    }
    
    // Check for graphics-related keywords
    if (lowerName.includes('radeon') || lowerName.includes('graphics') ||
        lowerName.includes('display') || lowerName.includes('video')) {
      return true;
    }
    
    // Check device class if available
    if (deviceClass) {
      return deviceClass.toLowerCase().includes('display');
    }
    
    return false;
  }

  /**
   * Map AMD device ID to product family name
   */
  mapDeviceIdToProductFamily(deviceId: string): string | null {
    const upperDeviceId = deviceId.toUpperCase();

    const mappings: Record<string, string> = {
      // RX 7000 Series (RDNA 3)
      '744C': 'RX 7900 XTX',
      '7448': 'RX 7900 XT',
      '747E': 'RX 7800 XT',
      '7470': 'RX 7700 XT',
      '7480': 'RX 7600',
      '7483': 'RX 7600 XT',

      // RX 6000 Series (RDNA 2)
      '73BF': 'RX 6900 XT',
      '73A5': 'RX 6800 XT',
      '73A3': 'RX 6800',
      '73DF': 'RX 6700 XT',
      '73D1': 'RX 6700',
      '73EF': 'RX 6650 XT',
      '73FF': 'RX 6600 XT',
      '73E3': 'RX 6600',
      '7422': 'RX 6500 XT',
      '743F': 'RX 6400',

      // RX 5000 Series (RDNA 1)
      '731F': 'RX 5700 XT',
      '7310': 'RX 5700',
      '7340': 'RX 5600 XT',
      '7341': 'RX 5500 XT',
      '7347': 'RX 5500',

      // Integrated Graphics (Ryzen APUs)
      '15D8': 'Radeon Vega 8', // Ryzen 5 3400G
      '15DD': 'Radeon Vega 11', // Ryzen 7 5700G
      '1638': 'Radeon Graphics', // Ryzen 5000 APU
      '164C': 'Radeon Graphics', // Ryzen 6000 APU
      '15E7': 'Radeon Graphics', // Ryzen 7000 APU
      '13C0': 'Radeon Graphics', // Ryzen APU (your device)
    };

    return mappings[upperDeviceId] || null;
  }

  /**
   * Get driver for specific AMD product
   */
  async getDriverForProduct(productFamily: string): Promise<ScrapedDriver | null> {
    // All Radeon products use the same unified Adrenalin driver
    const driver = await this.getLatestRadeonDriver();
    
    if (driver) {
      return {
        ...driver,
        deviceName: `AMD ${productFamily} Driver`,
        deviceId: productFamily.replace(/\s+/g, '_'),
      };
    }

    return null;
  }

  /**
   * Get supported product series
   */
  getProductSeries(): { id: string; name: string }[] {
    return [
      { id: 'rx7000', name: 'AMD Radeon RX 7000 Series' },
      { id: 'rx6000', name: 'AMD Radeon RX 6000 Series' },
      { id: 'rx5000', name: 'AMD Radeon RX 5000 Series' },
      { id: 'integrated', name: 'AMD Radeon Integrated Graphics' },
    ];
  }
}
