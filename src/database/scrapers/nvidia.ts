import axios from 'axios';
import { ScrapedDriver } from '../../shared/types';

interface NvidiaApiResponse {
  Success: string;
  IDS?: Array<{
    downloadInfo: NvidiaDownloadInfo;
  }>;
}

interface NvidiaDownloadInfo {
  Success: string;
  ID: string;
  Name: string;
  Version: string;
  ReleaseDateTime: string;
  DownloadURL: string;
  DownloadURLFileSize: string;
  IsWHQL: string;
  DetailsURL: string;
  ReleaseNotes: string;
}

interface NvidiaProduct {
  id: string;
  name: string;
}

export class NvidiaScraper {
  // NVIDIA's official driver lookup API used by GeForce Experience
  private readonly API_BASE = 'https://gfwsl.geforce.com/services_toolkit/services/com/nvidia/services/AjaxDriverService.php';

  /**
   * Get latest GeForce driver using NVIDIA's official API
   */
  async getLatestGeForceDriver(osId: string = '57'): Promise<ScrapedDriver | null> {
    try {
      // Parameters:
      // psid = Product Series ID (127 = GeForce RTX 40 Series desktop)
      // pfid = Product Family ID (933 = Generic GeForce for broad compatibility)
      // osID = Operating System (57 = Windows 10 64-bit, 135 = Windows 11)
      // languageCode = 1033 (English US)
      // isWHQL = 1 (WHQL certified only)
      // dch = 1 (DCH drivers for Windows 10+)
      const url = `${this.API_BASE}?func=DriverManualLookup&psid=127&pfid=933&osID=${osId}&languageCode=1033&isWHQL=1&dch=1&sort1=0&numberOfResults=1`;

      console.log('NVIDIA API: Fetching latest driver...');

      const response = await axios.get<NvidiaApiResponse>(url, {
        timeout: 30000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });

      if (response.data?.Success === '1' && response.data.IDS?.[0]?.downloadInfo) {
        const info = response.data.IDS[0].downloadInfo;
        
        console.log(`NVIDIA API: Found driver version ${info.Version}`);

        return {
          deviceName: decodeURIComponent(info.Name.replace(/%20/g, ' ')),
          deviceId: 'GEFORCE_GENERIC',
          version: info.Version,
          releaseDate: this.parseNvidiaDate(info.ReleaseDateTime),
          downloadUrl: info.DownloadURL,
          fileSize: this.parseFileSize(info.DownloadURLFileSize),
          supportedOs: ['Windows 10', 'Windows 11'],
          isWhql: info.IsWHQL === '1',
        };
      }

      console.log('NVIDIA API: No driver found in response');
      return null;
    } catch (error) {
      console.error('NVIDIA API error:', error);
      return null;
    }
  }

  /**
   * Get driver for specific GPU by product series and family IDs
   */
  async getDriverForProduct(
    productSeriesId: string,
    productFamilyId: string,
    osId: string = '57'
  ): Promise<ScrapedDriver | null> {
    try {
      const url = `${this.API_BASE}?func=DriverManualLookup&psid=${productSeriesId}&pfid=${productFamilyId}&osID=${osId}&languageCode=1033&isWHQL=1&dch=1&sort1=0&numberOfResults=1`;

      console.log(`NVIDIA API: Fetching driver for psid=${productSeriesId}, pfid=${productFamilyId}`);

      const response = await axios.get<NvidiaApiResponse>(url, {
        timeout: 30000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });

      if (response.data?.Success === '1' && response.data.IDS?.[0]?.downloadInfo) {
        const info = response.data.IDS[0].downloadInfo;

        return {
          deviceName: decodeURIComponent(info.Name.replace(/%20/g, ' ')),
          deviceId: `${productSeriesId}_${productFamilyId}`,
          version: info.Version,
          releaseDate: this.parseNvidiaDate(info.ReleaseDateTime),
          downloadUrl: info.DownloadURL,
          fileSize: this.parseFileSize(info.DownloadURLFileSize),
          supportedOs: ['Windows 10', 'Windows 11'],
          isWhql: info.IsWHQL === '1',
        };
      }

      return null;
    } catch (error) {
      console.error('NVIDIA API product error:', error);
      return null;
    }
  }

  /**
   * Map GPU device ID to NVIDIA product IDs
   * Returns psid (Product Series ID) and pfid (Product Family ID)
   */
  mapDeviceIdToProductId(deviceId: string): { psid: string; pfid: string } | null {
    const upperDeviceId = deviceId.toUpperCase();

    // Device ID to Product mapping based on NVIDIA's internal IDs
    // Reference: NVIDIA driver download page selections
    const mappings: Record<string, { psid: string; pfid: string }> = {
      // RTX 50 Series (psid: 135)
      '2B85': { psid: '135', pfid: '1007' },  // RTX 5090
      '2B84': { psid: '135', pfid: '1008' },  // RTX 5080
      '2B83': { psid: '135', pfid: '1009' },  // RTX 5070 Ti
      '2B82': { psid: '135', pfid: '1010' },  // RTX 5070

      // RTX 40 Series (psid: 127)
      '2684': { psid: '127', pfid: '953' },   // RTX 4090
      '2702': { psid: '127', pfid: '978' },   // RTX 4080 Super
      '2704': { psid: '127', pfid: '954' },   // RTX 4080
      '2705': { psid: '127', pfid: '979' },   // RTX 4070 Ti Super
      '2782': { psid: '127', pfid: '955' },   // RTX 4070 Ti
      '2783': { psid: '127', pfid: '980' },   // RTX 4070 Super
      '2786': { psid: '127', pfid: '967' },   // RTX 4070
      '2803': { psid: '127', pfid: '968' },   // RTX 4060 Ti
      '2882': { psid: '127', pfid: '969' },   // RTX 4060

      // RTX 30 Series (psid: 119)
      '2204': { psid: '119', pfid: '919' },   // RTX 3090
      '2206': { psid: '119', pfid: '917' },   // RTX 3080
      '2208': { psid: '119', pfid: '946' },   // RTX 3080 Ti
      '2484': { psid: '119', pfid: '918' },   // RTX 3070
      '2488': { psid: '119', pfid: '945' },   // RTX 3070 Ti
      '2503': { psid: '119', pfid: '932' },   // RTX 3060 Ti
      '2504': { psid: '119', pfid: '921' },   // RTX 3060
      '2507': { psid: '119', pfid: '949' },   // RTX 3050

      // RTX 20 Series (psid: 110)
      '1E04': { psid: '110', pfid: '853' },   // RTX 2080 Ti
      '1E07': { psid: '110', pfid: '852' },   // RTX 2080
      '1E81': { psid: '110', pfid: '877' },   // RTX 2080 Super
      '1F02': { psid: '110', pfid: '862' },   // RTX 2070
      '1F07': { psid: '110', pfid: '876' },   // RTX 2070 Super
      '1F08': { psid: '110', pfid: '871' },   // RTX 2060
      '1F47': { psid: '110', pfid: '883' },   // RTX 2060 Super

      // GTX 16 Series (psid: 115)
      '2182': { psid: '115', pfid: '904' },   // GTX 1660 Super
      '2183': { psid: '115', pfid: '906' },   // GTX 1650 Super
      '2184': { psid: '115', pfid: '898' },   // GTX 1660 Ti
      '2187': { psid: '115', pfid: '897' },   // GTX 1660
      '1F82': { psid: '115', pfid: '907' },   // GTX 1650

      // GTX 10 Series (psid: 107)
      '1B80': { psid: '107', pfid: '815' },   // GTX 1080
      '1B06': { psid: '107', pfid: '833' },   // GTX 1080 Ti
      '1B81': { psid: '107', pfid: '816' },   // GTX 1070
      '1B82': { psid: '107', pfid: '859' },   // GTX 1070 Ti
      '1C03': { psid: '107', pfid: '817' },   // GTX 1060 6GB
      '1C81': { psid: '107', pfid: '846' },   // GTX 1050 Ti
      '1C82': { psid: '107', pfid: '848' },   // GTX 1050
    };

    return mappings[upperDeviceId] || null;
  }

  /**
   * Get all supported product series
   */
  getProductSeries(): NvidiaProduct[] {
    return [
      { id: '135', name: 'GeForce RTX 50 Series' },
      { id: '127', name: 'GeForce RTX 40 Series' },
      { id: '119', name: 'GeForce RTX 30 Series' },
      { id: '110', name: 'GeForce RTX 20 Series' },
      { id: '115', name: 'GeForce 16 Series' },
      { id: '107', name: 'GeForce 10 Series' },
    ];
  }

  /**
   * Parse NVIDIA date format (e.g., "Thu Dec 04, 2025")
   */
  private parseNvidiaDate(dateStr: string): string {
    if (!dateStr) return new Date().toISOString().split('T')[0];

    try {
      const date = new Date(dateStr);
      if (!isNaN(date.getTime())) {
        return date.toISOString().split('T')[0];
      }
    } catch {}

    return new Date().toISOString().split('T')[0];
  }

  /**
   * Parse file size string (e.g., "919.57 MB")
   */
  private parseFileSize(sizeStr: string): number {
    if (!sizeStr) return 0;

    const match = sizeStr.match(/([\d.]+)\s*(KB|MB|GB)/i);
    if (match) {
      const value = parseFloat(match[1]);
      const unit = match[2].toUpperCase();

      switch (unit) {
        case 'KB': return Math.round(value * 1024);
        case 'MB': return Math.round(value * 1024 * 1024);
        case 'GB': return Math.round(value * 1024 * 1024 * 1024);
      }
    }

    return 0;
  }
}
