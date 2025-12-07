import { Driver, DriverUpdate, ParsedHardwareId } from "../../shared/types";
import { DriverDatabase } from "../../database/db";
import { NvidiaScraper } from "../../database/scrapers/nvidia";
import { AmdScraper } from "../../database/scrapers/amd";
import { IntelScraper } from "../../database/scrapers/intel";
import { DriverScanner } from "./driver-scanner";
import { CACHE } from "../../shared/constants";

export class UpdateChecker {
  private db: DriverDatabase;
  private nvidiaScraper: NvidiaScraper;
  private amdScraper: AmdScraper;
  private intelScraper: IntelScraper;
  private driverScanner: DriverScanner;

  constructor() {
    const dbInstance = DriverDatabase.getInstance();
    if (!dbInstance) {
      throw new Error("Failed to get DriverDatabase instance");
    }
    this.db = dbInstance;
    this.nvidiaScraper = new NvidiaScraper();
    this.amdScraper = new AmdScraper();
    this.intelScraper = new IntelScraper();
    this.driverScanner = new DriverScanner();
  }

  /**
   * Check all installed drivers for updates
   */
  async checkAllUpdates(drivers: Driver[]): Promise<DriverUpdate[]> {
    console.log(
      "UpdateChecker: Checking updates for",
      drivers.length,
      "drivers"
    );
    const updates: DriverUpdate[] = [];

    for (const driver of drivers) {
      try {
        const update = await this.checkSingleUpdate(driver);
        if (update) {
          console.log("UpdateChecker: Found update for", driver.deviceName);
          updates.push(update);
        }
      } catch (error) {
        console.error(`Error checking update for ${driver.deviceName}:`, error);
      }
    }

    console.log("UpdateChecker: Found", updates.length, "total updates");
    return updates;
  }

  /**
   * Check a single driver for updates
   */
  async checkSingleUpdate(driver: Driver): Promise<DriverUpdate | null> {
    const parsed = this.driverScanner.parseHardwareId(driver.hardwareId);
    if (!parsed) return null;

    // Determine which scraper to use based on vendor
    const vendorId = parsed.vendorId.toUpperCase();

    // Only log for known GPU vendors
    if (["10DE", "1002", "8086"].includes(vendorId)) {
      console.log(
        `UpdateChecker: Checking ${vendorId} driver - ${driver.deviceName}`
      );
    }

    let latestVersion: string | null = null;
    let downloadUrl: string = "";
    let releaseDate: string = "";
    let fileSize: number = 0;
    let sha256: string = "";
    let isWhql: boolean = true;

    try {
      switch (vendorId) {
        case "10DE": // NVIDIA
          const nvidiaResult = await this.checkNvidiaUpdate(parsed, driver);
          if (nvidiaResult) {
            latestVersion = nvidiaResult.version;
            downloadUrl = nvidiaResult.downloadUrl;
            releaseDate = nvidiaResult.releaseDate;
            fileSize = nvidiaResult.fileSize || 0;
            isWhql = nvidiaResult.isWhql ?? true;
          }
          break;

        case "1002": // AMD
          const amdResult = await this.checkAmdUpdate(parsed, driver);
          if (amdResult) {
            latestVersion = amdResult.version;
            downloadUrl = amdResult.downloadUrl;
            releaseDate = amdResult.releaseDate;
            isWhql = amdResult.isWhql ?? true;
          }
          break;

        case "8086": // Intel
        case "8087": // Intel Bluetooth
          const intelResult = await this.checkIntelUpdate(parsed, driver);
          if (intelResult) {
            latestVersion = intelResult.version;
            downloadUrl = intelResult.downloadUrl;
            releaseDate = intelResult.releaseDate;
            isWhql = intelResult.isWhql ?? true;
          }
          break;

        default:
          // Check local database for other vendors
          const dbResult = await this.checkDatabaseUpdate(parsed, driver);
          if (dbResult) {
            latestVersion = dbResult.version;
            downloadUrl = dbResult.downloadUrl;
            releaseDate = dbResult.releaseDate;
            fileSize = dbResult.fileSize;
            sha256 = dbResult.checksumSha256;
            isWhql = dbResult.isWhqlCertified;
          }
      }
    } catch (error) {
      console.error(`Error checking ${vendorId} update:`, error);
      return null;
    }

    // Compare versions
    if (latestVersion) {
      console.log(
        `UpdateChecker: ${driver.deviceName} - Current: ${driver.version}, Latest: ${latestVersion}`
      );
      if (this.isNewerVersion(latestVersion, driver.version)) {
        console.log(
          `UpdateChecker: Update available for ${driver.deviceName}!`
        );
        return {
          currentDriver: driver,
          availableVersion: latestVersion,
          releaseDate,
          downloadUrl,
          fileSize,
          sha256,
          isWhqlCertified: isWhql,
        };
      }
    }

    return null;
  }

  /**
   * Check if device is an NVIDIA GPU (not audio/other controller)
   */
  private isNvidiaGpu(deviceName: string): boolean {
    const lowerName = deviceName.toLowerCase();

    // Skip audio devices - they come with GPU driver but have different versioning
    if (
      lowerName.includes("audio") ||
      lowerName.includes("ses") ||
      lowerName.includes("sound")
    ) {
      return false;
    }

    // Skip USB/controller devices
    if (
      lowerName.includes("usb") ||
      (lowerName.includes("controller") && !lowerName.includes("geforce"))
    ) {
      return false;
    }

    // Must be GeForce, Quadro, RTX, GTX, etc.
    return (
      lowerName.includes("geforce") ||
      lowerName.includes("quadro") ||
      lowerName.includes("rtx") ||
      lowerName.includes("gtx") ||
      (lowerName.includes("nvidia") && lowerName.includes("graphics"))
    );
  }

  /**
   * Check NVIDIA driver update using official API
   */
  private async checkNvidiaUpdate(
    parsed: ParsedHardwareId,
    driver: Driver
  ): Promise<{
    version: string;
    downloadUrl: string;
    releaseDate: string;
    fileSize?: number;
    isWhql?: boolean;
  } | null> {
    // Skip non-GPU NVIDIA devices (audio controllers, etc.)
    if (!this.isNvidiaGpu(driver.deviceName)) {
      console.log(`NVIDIA: Skipping non-GPU device: ${driver.deviceName}`);
      return null;
    }

    // Check cache first
    const cacheKey = `nvidia_${parsed.deviceId}`;
    const cached = this.db.getCache("10DE", cacheKey);
    if (cached) {
      console.log(`NVIDIA: Using cached data for ${parsed.deviceId}`);
      return cached;
    }

    try {
      // Try to get driver for specific product
      const productInfo = this.nvidiaScraper.mapDeviceIdToProductId(
        parsed.deviceId
      );

      let result;
      if (productInfo) {
        console.log(
          `NVIDIA: Fetching driver for ${driver.deviceName} (psid=${productInfo.psid}, pfid=${productInfo.pfid})`
        );
        result = await this.nvidiaScraper.getDriverForProduct(
          productInfo.psid,
          productInfo.pfid
        );
      } else {
        // Fallback to generic GeForce driver
        console.log(
          `NVIDIA: No specific mapping for ${parsed.deviceId}, using generic GeForce driver`
        );
        result = await this.nvidiaScraper.getLatestGeForceDriver();
      }

      if (result) {
        const cacheData = {
          version: result.version,
          downloadUrl: result.downloadUrl,
          releaseDate: result.releaseDate,
          fileSize: result.fileSize,
          isWhql: result.isWhql,
        };

        // Cache for 24 hours
        this.db.setCache("10DE", cacheKey, cacheData, 24);
        return cacheData;
      }
    } catch (error) {
      console.error(
        `NVIDIA: Error fetching driver for ${driver.deviceName}:`,
        error
      );
    }

    return null;
  }

  isAmdGpu(deviceName: string): boolean {
    const lowerName = deviceName.toLowerCase();

    // Skip non-graphics devices
    if (
      lowerName.includes("audio") ||
      lowerName.includes("usb") ||
      lowerName.includes("controller")
    ) {
      return false;
    }

    // Must be Radeon, RX, Vega, etc.
    return (
      lowerName.includes("radeon") ||
      lowerName.includes("rx") ||
      lowerName.includes("vega") ||
      lowerName.includes("amd")
    );
  }

  /**
   * Check AMD driver update
   */
  private async checkAmdUpdate(
    parsed: ParsedHardwareId,
    driver: Driver
  ): Promise<{
    version: string;
    downloadUrl: string;
    releaseDate: string;
    isWhql?: boolean;
  } | null> {
    // Skip non-graphics AMD devices (audio, etc.) - they don't use Adrenalin driver
    if (!this.isAmdGpu(driver.deviceName)) {
      console.log(`AMD: Skipping non-graphics device: ${driver.deviceName}`);
      return null;
    }

    const cacheKey = `amd_${parsed.deviceId}`;
    const cached = this.db.getCache("1002", cacheKey);
    if (cached) {
      console.log(`AMD: Using cached data for ${parsed.deviceId}`);
      return cached;
    }

    try {
      // Try to get driver for specific product
      const productFamily = this.amdScraper.mapDeviceIdToProductFamily(
        parsed.deviceId
      );

      let result;
      if (productFamily) {
        console.log(
          `AMD: Fetching driver for ${driver.deviceName} (${productFamily})`
        );
        result = await this.amdScraper.getDriverForProduct(productFamily);
      } else {
        // Fallback to generic Radeon driver
        console.log(
          `AMD: No specific mapping for ${parsed.deviceId}, using generic Radeon driver`
        );
        result = await this.amdScraper.getLatestRadeonDriver();
      }

      if (result) {
        const cacheData = {
          version: result.version,
          downloadUrl: result.downloadUrl,
          releaseDate: result.releaseDate,
          isWhql: result.isWhql,
        };

        // Cache for 24 hours
        this.db.setCache("1002", cacheKey, cacheData, 24);
        return cacheData;
      }
    } catch (error) {
      console.error(
        `AMD: Error fetching driver for ${driver.deviceName}:`,
        error
      );
    }

    return null;
  }

  /**
   * Check Intel driver update
   */
  private async checkIntelUpdate(
    parsed: ParsedHardwareId,
    driver: Driver
  ): Promise<{
    version: string;
    downloadUrl: string;
    releaseDate: string;
    isWhql?: boolean;
  } | null> {
    const cacheKey = `intel_${parsed.deviceId}`;
    const cached = this.db.getCache("8086", cacheKey);
    if (cached) {
      return cached;
    }

    const product = this.intelScraper.mapDeviceIdToProductType(parsed.deviceId);

    let result;
    if (product) {
      result = await this.intelScraper.getDriverForProduct(product);
    } else {
      // Determine type from driver category
      switch (driver.deviceClass) {
        case "gpu":
          result = await this.intelScraper.getLatestGraphicsDriver();
          break;
        case "network":
          result = await this.intelScraper.getLatestWiFiDriver();
          break;
        default:
          result = await this.intelScraper.getLatestGraphicsDriver();
      }
    }

    if (result) {
      const cacheData = {
        version: result.version,
        downloadUrl: result.downloadUrl,
        releaseDate: result.releaseDate,
        isWhql: result.isWhql,
      };

      this.db.setCache("8086", cacheKey, cacheData, 24);
      return cacheData;
    }

    return null;
  }

  /**
   * Check local database for driver update
   */
  private async checkDatabaseUpdate(
    parsed: ParsedHardwareId,
    driver: Driver
  ): Promise<{
    version: string;
    downloadUrl: string;
    releaseDate: string;
    fileSize: number;
    checksumSha256: string;
    isWhqlCertified: boolean;
  } | null> {
    // Look up device in database
    const device = this.db.findDeviceByHardwareId(driver.hardwareId);
    if (!device) return null;

    // Get Windows version
    const osVersion = this.getWindowsVersion();

    // Get latest driver from database
    const latestDriver = this.db.getLatestDriver(device.id, osVersion, "x64");
    if (!latestDriver) return null;

    return {
      version: latestDriver.version,
      downloadUrl: latestDriver.downloadUrl,
      releaseDate: latestDriver.releaseDate,
      fileSize: latestDriver.fileSize,
      checksumSha256: latestDriver.checksumSha256,
      isWhqlCertified: latestDriver.isWhqlCertified,
    };
  }

  /**
   * Compare two version strings
   * Returns true if version1 is newer than version2
   */
  private isNewerVersion(version1: string, version2: string): boolean {
    // Handle "Latest" placeholder
    if (version1 === "Latest" || version1 === "Unknown") {
      return false;
    }
    if (version2 === "Unknown") {
      return true;
    }

    // Convert NVIDIA Windows driver format (e.g., 32.0.15.8180 -> 581.80)
    const normalizedV1 = this.normalizeDriverVersion(version1);
    const normalizedV2 = this.normalizeDriverVersion(version2);

    console.log(
      `Version comparison: ${version1} (${normalizedV1}) vs ${version2} (${normalizedV2})`
    );

    // Normalize version strings
    const v1Parts = this.parseVersion(normalizedV1);
    const v2Parts = this.parseVersion(normalizedV2);

    for (let i = 0; i < Math.max(v1Parts.length, v2Parts.length); i++) {
      const part1 = v1Parts[i] || 0;
      const part2 = v2Parts[i] || 0;

      if (part1 > part2) return true;
      if (part1 < part2) return false;
    }

    return false;
  }

  /**
   * Parse version string into numeric parts
   */
  private parseVersion(version: string): number[] {
    // Remove common prefixes/suffixes
    const cleaned = version
      .replace(/^v/i, "")
      .replace(/[a-zA-Z]+$/, "")
      .trim();

    // Split by common delimiters
    const parts = cleaned.split(/[.\-_]/);

    return parts.map((part) => parseInt(part, 10)).filter((num) => !isNaN(num));
  }

  /**
   * Normalize driver version - converts Windows driver format to vendor format
   * NVIDIA Windows format: 32.0.15.8180 -> last 5 digits: 581.80
   * AMD Windows format: 32.0.21033.3005 -> use original or extract
   */
  private normalizeDriverVersion(version: string): string {
    const parts = version.split(".");

    // NVIDIA Windows driver format detection (starts with 3X.0.1X.XXXX)
    if (
      parts.length === 4 &&
      parts[0].startsWith("3") &&
      parts[1] === "0" &&
      parts[2].startsWith("1")
    ) {
      // Extract last 5 digits from the combined last two parts
      // 32.0.15.8180 -> 15 + 8180 -> 158180 -> take last 5 -> 58180 -> 581.80
      const combined = parts[2] + parts[3];
      if (combined.length >= 5) {
        const last5 = combined.slice(-5);
        const major = last5.slice(0, 3);
        const minor = last5.slice(3);
        return `${parseInt(major, 10)}.${minor}`;
      }
    }

    // AMD Windows driver format (32.0.XXXXX.XXXX)
    if (parts.length === 4 && parts[0].startsWith("3") && parts[1] === "0") {
      // Return original for comparison with AMD version like 24.12.1
      return version;
    }

    // Return original if not a Windows driver format
    return version;
  }

  /**
   * Get current Windows version string
   */
  private getWindowsVersion(): string {
    // Could detect via registry or os.release()
    // Default to Windows 10 for now
    return "Windows 10";
  }
}
