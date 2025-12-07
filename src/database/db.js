"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DriverDatabase = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const electron_1 = require("electron");
class DriverDatabase {
    db;
    static instance = null;
    constructor(dbPath) {
        this.db = new better_sqlite3_1.default(dbPath);
        this.db.pragma('journal_mode = WAL');
        this.initializeSchema();
    }
    /**
     * Get singleton instance
     */
    static getInstance() {
        if (!DriverDatabase.instance) {
            const userDataPath = electron_1.app?.getPath?.('userData') || process.cwd();
            const dbPath = path.join(userDataPath, 'driver-database.sqlite');
            DriverDatabase.instance = new DriverDatabase(dbPath);
        }
        return DriverDatabase.instance;
    }
    /**
     * Initialize database schema
     */
    initializeSchema() {
        const schemaPath = path.join(__dirname, 'schema.sql');
        try {
            if (fs.existsSync(schemaPath)) {
                const schema = fs.readFileSync(schemaPath, 'utf-8');
                this.db.exec(schema);
            }
            else {
                // Embedded schema as fallback
                this.createTablesManually();
            }
        }
        catch (error) {
            console.error('Failed to initialize schema:', error);
            this.createTablesManually();
        }
    }
    createTablesManually() {
        this.db.exec(`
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
        ('10DE', 'NVIDIA', 'https://www.nvidia.com', 'nvidia'),
        ('1002', 'AMD', 'https://www.amd.com', 'amd'),
        ('8086', 'Intel', 'https://www.intel.com', 'intel'),
        ('10EC', 'Realtek', 'https://www.realtek.com', 'realtek');
    `);
    }
    // ==================== Vendor Operations ====================
    getVendor(vendorId) {
        const row = this.db.prepare('SELECT * FROM vendors WHERE id = ?').get(vendorId);
        return row ? this.mapToVendor(row) : null;
    }
    getAllVendors() {
        const rows = this.db.prepare('SELECT * FROM vendors').all();
        return rows.map((row) => this.mapToVendor(row));
    }
    // ==================== Device Operations ====================
    getDevice(vendorId, deviceId, subsystemId) {
        let query = 'SELECT * FROM devices WHERE vendor_id = ? AND device_id = ?';
        const params = [vendorId, deviceId];
        if (subsystemId) {
            query += ' AND subsystem_id = ?';
            params.push(subsystemId);
        }
        else {
            query += ' AND subsystem_id IS NULL';
        }
        const row = this.db.prepare(query).get(...params);
        return row ? this.mapToDevice(row) : null;
    }
    findDeviceByHardwareId(hardwareId) {
        const mapping = this.db
            .prepare('SELECT device_id FROM hardware_id_mappings WHERE hardware_id = ?')
            .get(hardwareId);
        if (mapping) {
            const device = this.db
                .prepare('SELECT * FROM devices WHERE id = ?')
                .get(mapping.device_id);
            return device ? this.mapToDevice(device) : null;
        }
        return null;
    }
    upsertDevice(device) {
        const stmt = this.db.prepare(`
      INSERT INTO devices (vendor_id, device_id, subsystem_id, device_name, category)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(vendor_id, device_id, subsystem_id) 
      DO UPDATE SET device_name = excluded.device_name, category = excluded.category
    `);
        const result = stmt.run(device.vendorId, device.deviceId, device.subsystemId || null, device.deviceName, device.category);
        return result.lastInsertRowid;
    }
    // ==================== Driver Operations ====================
    getLatestDriver(deviceId, osVersion, architecture) {
        const row = this.db
            .prepare(`
        SELECT * FROM drivers 
        WHERE device_id = ? AND os_version = ? AND architecture = ? AND is_beta = 0
        ORDER BY version DESC
        LIMIT 1
      `)
            .get(deviceId, osVersion, architecture);
        return row ? this.mapToDriverRecord(row) : null;
    }
    getAllDriverVersions(deviceId) {
        const rows = this.db
            .prepare('SELECT * FROM drivers WHERE device_id = ? ORDER BY version DESC')
            .all(deviceId);
        return rows.map((row) => this.mapToDriverRecord(row));
    }
    upsertDriver(driver) {
        const stmt = this.db.prepare(`
      INSERT INTO drivers (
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
        release_notes = excluded.release_notes
    `);
        const result = stmt.run(driver.deviceId, driver.version, driver.releaseDate, driver.osVersion, driver.architecture, driver.downloadUrl, driver.fileSize, driver.checksumSha256, driver.isWhqlCertified ? 1 : 0, driver.isBeta ? 1 : 0, driver.releaseNotes || null);
        return result.lastInsertRowid;
    }
    // ==================== Hardware ID Mapping Operations ====================
    addHardwareIdMapping(hardwareId, deviceId, priority = 0) {
        const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO hardware_id_mappings (hardware_id, device_id, priority)
      VALUES (?, ?, ?)
    `);
        stmt.run(hardwareId, deviceId, priority);
    }
    // ==================== Cache Operations ====================
    getCache(vendorId, cacheKey) {
        const row = this.db
            .prepare(`
        SELECT cache_data FROM scrape_cache 
        WHERE vendor_id = ? AND cache_key = ? AND expires_at > datetime('now')
      `)
            .get(vendorId, cacheKey);
        if (row) {
            try {
                return JSON.parse(row.cache_data);
            }
            catch {
                return null;
            }
        }
        return null;
    }
    setCache(vendorId, cacheKey, data, ttlHours = 24) {
        const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO scrape_cache (vendor_id, cache_key, cache_data, scraped_at, expires_at)
      VALUES (?, ?, ?, datetime('now'), datetime('now', '+' || ? || ' hours'))
    `);
        stmt.run(vendorId, cacheKey, JSON.stringify(data), ttlHours);
    }
    clearExpiredCache() {
        this.db.prepare("DELETE FROM scrape_cache WHERE expires_at <= datetime('now')").run();
    }
    // ==================== Mapping Helpers ====================
    mapToVendor(row) {
        return {
            id: row.id,
            name: row.name,
            website: row.website,
            scraperType: row.scraper_type,
        };
    }
    mapToDevice(row) {
        return {
            id: row.id,
            vendorId: row.vendor_id,
            deviceId: row.device_id,
            subsystemId: row.subsystem_id || undefined,
            deviceName: row.device_name,
            category: row.category,
        };
    }
    mapToDriverRecord(row) {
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
    /**
     * Close database connection
     */
    close() {
        this.db.close();
        DriverDatabase.instance = null;
    }
}
exports.DriverDatabase = DriverDatabase;
