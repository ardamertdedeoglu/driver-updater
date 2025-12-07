import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';
import {
  Vendor,
  Device,
  DriverRecord,
  DriverCategory,
} from '../shared/types';

export class DriverDatabase {
  private db: SqlJsDatabase | null = null;
  private dbPath: string;
  private static instance: DriverDatabase | null = null;

  private constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  /**
   * Get singleton instance
   */
  static getInstance(): DriverDatabase {
    if (!DriverDatabase.instance) {
      const userDataPath = app?.getPath?.('userData') || process.cwd();
      const dbPath = path.join(userDataPath, 'driver-database.sqlite');
      DriverDatabase.instance = new DriverDatabase(dbPath);
    }
    return DriverDatabase.instance;
  }

  /**
   * Initialize database (must be called before using)
   */
  async initialize(): Promise<void> {
    if (this.db) return;

    const SQL = await initSqlJs();

    // Load existing database or create new
    if (fs.existsSync(this.dbPath)) {
      const buffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(buffer);
    } else {
      this.db = new SQL.Database();
    }

    this.initializeSchema();
    this.saveToFile();
  }

  /**
   * Initialize database schema
   */
  private initializeSchema(): void {
    if (!this.db) return;

    this.db.run(`
      CREATE TABLE IF NOT EXISTS vendors (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        website TEXT,
        scraper_type TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS devices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vendor_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        subsystem_id TEXT,
        device_name TEXT NOT NULL,
        category TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(vendor_id, device_id, subsystem_id)
      );

      CREATE TABLE IF NOT EXISTS drivers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        device_id INTEGER NOT NULL,
        version TEXT NOT NULL,
        release_date DATE,
        os_version TEXT NOT NULL,
        architecture TEXT NOT NULL,
        download_url TEXT NOT NULL,
        file_size INTEGER,
        checksum_sha256 TEXT,
        is_whql_certified INTEGER DEFAULT 0,
        is_beta INTEGER DEFAULT 0,
        release_notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(device_id, version, os_version, architecture)
      );

      CREATE TABLE IF NOT EXISTS hardware_id_mappings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        hardware_id TEXT NOT NULL UNIQUE,
        device_id INTEGER NOT NULL,
        priority INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS scrape_cache (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vendor_id TEXT NOT NULL,
        cache_key TEXT NOT NULL,
        cache_data TEXT NOT NULL,
        scraped_at DATETIME NOT NULL,
        expires_at DATETIME NOT NULL,
        UNIQUE(vendor_id, cache_key)
      );

      INSERT OR IGNORE INTO vendors (id, name, website, scraper_type) VALUES
        ('10DE', 'NVIDIA', 'https://www.nvidia.com', 'nvidia');
      INSERT OR IGNORE INTO vendors (id, name, website, scraper_type) VALUES
        ('1002', 'AMD', 'https://www.amd.com', 'amd');
      INSERT OR IGNORE INTO vendors (id, name, website, scraper_type) VALUES
        ('8086', 'Intel', 'https://www.intel.com', 'intel');
      INSERT OR IGNORE INTO vendors (id, name, website, scraper_type) VALUES
        ('10EC', 'Realtek', 'https://www.realtek.com', 'realtek');
    `);
  }

  /**
   * Save database to file
   */
  private saveToFile(): void {
    if (!this.db) return;

    const data = this.db.export();
    const buffer = Buffer.from(data);
    
    // Ensure directory exists
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(this.dbPath, buffer);
  }

  // ==================== Vendor Operations ====================

  getVendor(vendorId: string): Vendor | null {
    if (!this.db) return null;

    const result = this.db.exec('SELECT * FROM vendors WHERE id = ?', [vendorId]);
    if (result.length === 0 || result[0].values.length === 0) return null;

    return this.mapToVendor(result[0].columns, result[0].values[0]);
  }

  getAllVendors(): Vendor[] {
    if (!this.db) return [];

    const result = this.db.exec('SELECT * FROM vendors');
    if (result.length === 0) return [];

    return result[0].values.map((row: any[]) => this.mapToVendor(result[0].columns, row));
  }

  // ==================== Device Operations ====================

  getDevice(vendorId: string, deviceId: string, subsystemId?: string): Device | null {
    if (!this.db) return null;

    let query = 'SELECT * FROM devices WHERE vendor_id = ? AND device_id = ?';
    const params: any[] = [vendorId, deviceId];

    if (subsystemId) {
      query += ' AND subsystem_id = ?';
      params.push(subsystemId);
    } else {
      query += ' AND subsystem_id IS NULL';
    }

    const result = this.db.exec(query, params);
    if (result.length === 0 || result[0].values.length === 0) return null;

    return this.mapToDevice(result[0].columns, result[0].values[0]);
  }

  findDeviceByHardwareId(hardwareId: string): Device | null {
    if (!this.db) return null;

    const mappingResult = this.db.exec(
      'SELECT device_id FROM hardware_id_mappings WHERE hardware_id = ?',
      [hardwareId]
    );

    if (mappingResult.length === 0 || mappingResult[0].values.length === 0) {
      return null;
    }

    const deviceIdValue = mappingResult[0].values[0][0];

    const deviceResult = this.db.exec(
      'SELECT * FROM devices WHERE id = ?',
      [deviceIdValue]
    );

    if (deviceResult.length === 0 || deviceResult[0].values.length === 0) {
      return null;
    }

    return this.mapToDevice(deviceResult[0].columns, deviceResult[0].values[0]);
  }

  upsertDevice(device: Omit<Device, 'id'>): number {
    if (!this.db) return -1;

    this.db.run(
      `INSERT INTO devices (vendor_id, device_id, subsystem_id, device_name, category)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(vendor_id, device_id, subsystem_id) 
       DO UPDATE SET device_name = excluded.device_name, category = excluded.category`,
      [
        device.vendorId,
        device.deviceId,
        device.subsystemId || null,
        device.deviceName,
        device.category,
      ]
    );

    this.saveToFile();

    const result = this.db.exec('SELECT last_insert_rowid()');
    return result.length > 0 ? (result[0].values[0][0] as number) : -1;
  }

  // ==================== Driver Operations ====================

  getLatestDriver(
    deviceId: number,
    osVersion: string,
    architecture: string
  ): DriverRecord | null {
    if (!this.db) return null;

    const result = this.db.exec(
      `SELECT * FROM drivers 
       WHERE device_id = ? AND os_version = ? AND architecture = ? AND is_beta = 0
       ORDER BY version DESC
       LIMIT 1`,
      [deviceId, osVersion, architecture]
    );

    if (result.length === 0 || result[0].values.length === 0) return null;

    return this.mapToDriverRecord(result[0].columns, result[0].values[0]);
  }

  getAllDriverVersions(deviceId: number): DriverRecord[] {
    if (!this.db) return [];

    const result = this.db.exec(
      'SELECT * FROM drivers WHERE device_id = ? ORDER BY version DESC',
      [deviceId]
    );

    if (result.length === 0) return [];

    return result[0].values.map((row: any[]) =>
      this.mapToDriverRecord(result[0].columns, row)
    );
  }

  upsertDriver(driver: Omit<DriverRecord, 'id'>): number {
    if (!this.db) return -1;

    this.db.run(
      `INSERT INTO drivers (
        device_id, version, release_date, os_version, architecture,
        download_url, file_size, checksum_sha256, is_whql_certified, is_beta, release_notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(device_id, version, os_version, architecture)
      DO UPDATE SET
        download_url = excluded.download_url,
        file_size = excluded.file_size,
        checksum_sha256 = excluded.checksum_sha256,
        is_whql_certified = excluded.is_whql_certified,
        release_notes = excluded.release_notes`,
      [
        driver.deviceId,
        driver.version,
        driver.releaseDate,
        driver.osVersion,
        driver.architecture,
        driver.downloadUrl,
        driver.fileSize,
        driver.checksumSha256,
        driver.isWhqlCertified ? 1 : 0,
        driver.isBeta ? 1 : 0,
        driver.releaseNotes || null,
      ]
    );

    this.saveToFile();

    const result = this.db.exec('SELECT last_insert_rowid()');
    return result.length > 0 ? (result[0].values[0][0] as number) : -1;
  }

  // ==================== Hardware ID Mapping Operations ====================

  addHardwareIdMapping(
    hardwareId: string,
    deviceId: number,
    priority: number = 0
  ): void {
    if (!this.db) return;

    this.db.run(
      `INSERT OR REPLACE INTO hardware_id_mappings (hardware_id, device_id, priority)
       VALUES (?, ?, ?)`,
      [hardwareId, deviceId, priority]
    );

    this.saveToFile();
  }

  // ==================== Cache Operations ====================

  getCache(vendorId: string, cacheKey: string): any | null {
    if (!this.db) return null;

    const result = this.db.exec(
      `SELECT cache_data FROM scrape_cache 
       WHERE vendor_id = ? AND cache_key = ? AND expires_at > datetime('now')`,
      [vendorId, cacheKey]
    );

    if (result.length === 0 || result[0].values.length === 0) return null;

    try {
      return JSON.parse(result[0].values[0][0] as string);
    } catch {
      return null;
    }
  }

  setCache(
    vendorId: string,
    cacheKey: string,
    data: any,
    ttlHours: number = 24
  ): void {
    if (!this.db) return;

    this.db.run(
      `INSERT OR REPLACE INTO scrape_cache (vendor_id, cache_key, cache_data, scraped_at, expires_at)
       VALUES (?, ?, ?, datetime('now'), datetime('now', '+' || ? || ' hours'))`,
      [vendorId, cacheKey, JSON.stringify(data), ttlHours]
    );

    this.saveToFile();
  }

  clearExpiredCache(): void {
    if (!this.db) return;

    this.db.run("DELETE FROM scrape_cache WHERE expires_at <= datetime('now')");
    this.saveToFile();
  }

  clearVendorCache(vendorId: string): void {
    if (!this.db) return;

    console.log(`Clearing cache for vendor: ${vendorId}`);
    this.db.run("DELETE FROM scrape_cache WHERE vendor_id = ?", [vendorId]);
    this.saveToFile();
  }

  clearAllCache(): void {
    if (!this.db) return;

    console.log('Clearing all cache');
    this.db.run("DELETE FROM scrape_cache");
    this.saveToFile();
  }

  // ==================== Mapping Helpers ====================

  private mapToVendor(columns: string[], values: any[]): Vendor {
    const row = this.toObject(columns, values);
    return {
      id: row.id,
      name: row.name,
      website: row.website,
      scraperType: row.scraper_type,
    };
  }

  private mapToDevice(columns: string[], values: any[]): Device {
    const row = this.toObject(columns, values);
    return {
      id: row.id,
      vendorId: row.vendor_id,
      deviceId: row.device_id,
      subsystemId: row.subsystem_id || undefined,
      deviceName: row.device_name,
      category: row.category as DriverCategory,
    };
  }

  private mapToDriverRecord(columns: string[], values: any[]): DriverRecord {
    const row = this.toObject(columns, values);
    return {
      id: row.id,
      deviceId: row.device_id,
      version: row.version,
      releaseDate: row.release_date,
      osVersion: row.os_version,
      architecture: row.architecture,
      downloadUrl: row.download_url,
      fileSize: row.file_size,
      checksumSha256: row.checksum_sha256,
      isWhqlCertified: row.is_whql_certified === 1,
      isBeta: row.is_beta === 1,
      releaseNotes: row.release_notes || undefined,
    };
  }

  private toObject(columns: string[], values: any[]): Record<string, any> {
    const obj: Record<string, any> = {};
    columns.forEach((col, i) => {
      obj[col] = values[i];
    });
    return obj;
  }

  /**
   * Close database connection
   */
  close(): void {
    if (this.db) {
      this.saveToFile();
      this.db.close();
      this.db = null;
    }
    DriverDatabase.instance = null;
  }
}
