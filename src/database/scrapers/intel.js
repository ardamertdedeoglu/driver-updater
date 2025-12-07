"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IntelScraper = void 0;
class IntelScraper {
    baseHeaders = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json, text/html,application/xhtml+xml',
    };
    /**
     * Get latest Intel Graphics driver
     * Note: Full implementation requires Puppeteer
     */
    async getLatestGraphicsDriver() {
        try {
            // Intel Download Center requires JavaScript rendering
            // This returns a placeholder structure
            return {
                deviceName: 'Intel Graphics Driver',
                deviceId: 'INTEL_GRAPHICS_GENERIC',
                version: 'Latest',
                releaseDate: new Date().toISOString().split('T')[0],
                downloadUrl: 'https://www.intel.com/content/www/us/en/download/785597/intel-arc-iris-xe-graphics-windows.html',
                supportedOs: ['Windows 10', 'Windows 11'],
                isWhql: true,
            };
        }
        catch (error) {
            console.error('Intel scraper error:', error);
            return null;
        }
    }
    /**
     * Get latest Intel WiFi driver
     */
    async getLatestWiFiDriver() {
        try {
            return {
                deviceName: 'Intel WiFi Driver',
                deviceId: 'INTEL_WIFI_GENERIC',
                version: 'Latest',
                releaseDate: new Date().toISOString().split('T')[0],
                downloadUrl: 'https://www.intel.com/content/www/us/en/download/19351/windows-10-and-windows-11-wi-fi-drivers-for-intel-wireless-adapters.html',
                supportedOs: ['Windows 10', 'Windows 11'],
                isWhql: true,
            };
        }
        catch (error) {
            console.error('Intel WiFi scraper error:', error);
            return null;
        }
    }
    /**
     * Get latest Intel Bluetooth driver
     */
    async getLatestBluetoothDriver() {
        try {
            return {
                deviceName: 'Intel Bluetooth Driver',
                deviceId: 'INTEL_BT_GENERIC',
                version: 'Latest',
                releaseDate: new Date().toISOString().split('T')[0],
                downloadUrl: 'https://www.intel.com/content/www/us/en/download/18649/intel-wireless-bluetooth-for-windows-10-and-windows-11.html',
                supportedOs: ['Windows 10', 'Windows 11'],
                isWhql: true,
            };
        }
        catch (error) {
            console.error('Intel Bluetooth scraper error:', error);
            return null;
        }
    }
    /**
     * Map Intel device ID to product type
     */
    mapDeviceIdToProductType(deviceId) {
        const mappings = {
            // Arc Graphics
            '56A0': { id: '56A0', name: 'Intel Arc A770', type: 'graphics' },
            '56A1': { id: '56A1', name: 'Intel Arc A750', type: 'graphics' },
            '56A5': { id: '56A5', name: 'Intel Arc A580', type: 'graphics' },
            '5690': { id: '5690', name: 'Intel Arc A370M', type: 'graphics' },
            // Iris Xe
            '9A49': { id: '9A49', name: 'Intel Iris Xe Graphics', type: 'graphics' },
            '9A40': { id: '9A40', name: 'Intel Iris Xe Graphics', type: 'graphics' },
            '46A6': { id: '46A6', name: 'Intel Iris Xe Graphics', type: 'graphics' },
            // UHD Graphics
            '4626': { id: '4626', name: 'Intel UHD Graphics', type: 'graphics' },
            '4628': { id: '4628', name: 'Intel UHD Graphics', type: 'graphics' },
            '3E92': { id: '3E92', name: 'Intel UHD Graphics 630', type: 'graphics' },
            // WiFi
            '2725': { id: '2725', name: 'Intel Wi-Fi 6E AX211', type: 'wifi' },
            '2723': { id: '2723', name: 'Intel Wi-Fi 6 AX201', type: 'wifi' },
            '24FD': { id: '24FD', name: 'Intel Wireless-AC 9260', type: 'wifi' },
            '24F3': { id: '24F3', name: 'Intel Wireless-AC 8265', type: 'wifi' },
            // Bluetooth (uses same IDs often)
        };
        return mappings[deviceId.toUpperCase()] || null;
    }
    /**
     * Get driver for specific Intel product
     */
    async getDriverForProduct(product) {
        const downloadUrls = {
            graphics: 'https://www.intel.com/content/www/us/en/download/785597/intel-arc-iris-xe-graphics-windows.html',
            wifi: 'https://www.intel.com/content/www/us/en/download/19351/windows-10-and-windows-11-wi-fi-drivers-for-intel-wireless-adapters.html',
            bluetooth: 'https://www.intel.com/content/www/us/en/download/18649/intel-wireless-bluetooth-for-windows-10-and-windows-11.html',
            chipset: 'https://www.intel.com/content/www/us/en/download/19347/chipset-inf-utility.html',
        };
        return {
            deviceName: `${product.name} Driver`,
            deviceId: product.id,
            version: 'Latest',
            releaseDate: new Date().toISOString().split('T')[0],
            downloadUrl: downloadUrls[product.type] || downloadUrls.graphics,
            supportedOs: ['Windows 10', 'Windows 11'],
            isWhql: true,
        };
    }
}
exports.IntelScraper = IntelScraper;
/**
 * Intel Puppeteer Scraper (for full implementation)
 * Uncomment when Puppeteer is configured
 */
/*
import puppeteer from 'puppeteer';

export class IntelPuppeteerScraper {
  private browser: puppeteer.Browser | null = null;

  async init(): Promise<void> {
    this.browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
  }

  async getLatestGraphicsDriver(): Promise<ScrapedDriver | null> {
    if (!this.browser) await this.init();

    const page = await this.browser!.newPage();
    
    try {
      await page.goto(
        'https://www.intel.com/content/www/us/en/download/785597/intel-arc-iris-xe-graphics-windows.html',
        { waitUntil: 'networkidle2', timeout: 60000 }
      );

      // Wait for download info
      await page.waitForSelector('.download-version', { timeout: 30000 });

      const driverInfo = await page.evaluate(() => {
        const version = document.querySelector('.download-version')?.textContent;
        const date = document.querySelector('.download-date')?.textContent;
        const downloadBtn = document.querySelector('a.download-btn') as HTMLAnchorElement;
        
        return {
          version: version?.trim() || 'Unknown',
          releaseDate: date?.trim() || '',
          downloadUrl: downloadBtn?.href || '',
        };
      });

      await page.close();

      return {
        deviceName: 'Intel Arc & Iris Xe Graphics Driver',
        deviceId: 'INTEL_GRAPHICS',
        version: driverInfo.version,
        releaseDate: driverInfo.releaseDate,
        downloadUrl: driverInfo.downloadUrl,
        supportedOs: ['Windows 10', 'Windows 11'],
        isWhql: true,
      };
    } catch (error) {
      console.error('Intel Puppeteer scraper error:', error);
      await page.close();
      return null;
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
*/
