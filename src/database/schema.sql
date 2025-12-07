-- Driver Updater Database Schema

-- Vendors table (GPU, Audio, Network manufacturers)
CREATE TABLE IF NOT EXISTS vendors (
    id TEXT PRIMARY KEY,              -- VEN_XXXX (e.g., '10DE' for NVIDIA)
    name TEXT NOT NULL,               -- Human readable name
    website TEXT,                     -- Official website
    scraper_type TEXT NOT NULL,       -- 'nvidia', 'amd', 'intel', 'realtek', 'generic'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Devices table (Individual hardware devices)
CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id TEXT NOT NULL REFERENCES vendors(id),
    device_id TEXT NOT NULL,          -- DEV_XXXX
    subsystem_id TEXT,                -- SUBSYS_XXXXXXXX (OEM specific, nullable)
    device_name TEXT NOT NULL,        -- Human readable device name
    category TEXT NOT NULL,           -- 'gpu', 'audio', 'network', 'chipset', etc.
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(vendor_id, device_id, subsystem_id)
);

-- Drivers table (Available driver versions)
CREATE TABLE IF NOT EXISTS drivers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id INTEGER NOT NULL REFERENCES devices(id),
    version TEXT NOT NULL,            -- Driver version string
    release_date DATE,                -- Release date
    os_version TEXT NOT NULL,         -- 'Windows 10', 'Windows 11'
    architecture TEXT NOT NULL,       -- 'x64', 'x86', 'arm64'
    download_url TEXT NOT NULL,       -- Direct download URL (HTTPS)
    file_size INTEGER,                -- File size in bytes
    checksum_sha256 TEXT,             -- SHA256 hash for verification
    is_whql_certified INTEGER DEFAULT 0,  -- WHQL certification status
    is_beta INTEGER DEFAULT 0,        -- Beta driver flag
    release_notes TEXT,               -- Release notes / changelog
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(device_id, version, os_version, architecture)
);

-- Hardware ID mappings (Maps system hardware IDs to devices)
CREATE TABLE IF NOT EXISTS hardware_id_mappings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hardware_id TEXT NOT NULL UNIQUE, -- Full hardware ID string from system
    device_id INTEGER NOT NULL REFERENCES devices(id),
    priority INTEGER DEFAULT 0,       -- Matching priority (higher = better match)
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Scrape cache (Cache scraped data to avoid rate limiting)
CREATE TABLE IF NOT EXISTS scrape_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id TEXT NOT NULL REFERENCES vendors(id),
    cache_key TEXT NOT NULL,          -- Unique key for this cache entry
    cache_data TEXT NOT NULL,         -- JSON cached data
    scraped_at DATETIME NOT NULL,     -- When data was scraped
    expires_at DATETIME NOT NULL,     -- When cache expires
    UNIQUE(vendor_id, cache_key)
);

-- Indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_devices_vendor ON devices(vendor_id);
CREATE INDEX IF NOT EXISTS idx_devices_category ON devices(category);
CREATE INDEX IF NOT EXISTS idx_devices_lookup ON devices(vendor_id, device_id);
CREATE INDEX IF NOT EXISTS idx_drivers_device ON drivers(device_id);
CREATE INDEX IF NOT EXISTS idx_drivers_version ON drivers(device_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_drivers_os ON drivers(os_version, architecture);
CREATE INDEX IF NOT EXISTS idx_hwid_lookup ON hardware_id_mappings(hardware_id);
CREATE INDEX IF NOT EXISTS idx_cache_expiry ON scrape_cache(expires_at);

-- Insert default vendors
INSERT OR IGNORE INTO vendors (id, name, website, scraper_type) VALUES
    ('10DE', 'NVIDIA', 'https://www.nvidia.com', 'nvidia'),
    ('1002', 'AMD', 'https://www.amd.com', 'amd'),
    ('8086', 'Intel', 'https://www.intel.com', 'intel'),
    ('10EC', 'Realtek', 'https://www.realtek.com', 'realtek'),
    ('14E4', 'Broadcom', 'https://www.broadcom.com', 'generic'),
    ('168C', 'Qualcomm Atheros', 'https://www.qualcomm.com', 'generic'),
    ('1969', 'Qualcomm Atheros', 'https://www.qualcomm.com', 'generic'),
    ('8087', 'Intel (Bluetooth)', 'https://www.intel.com', 'intel');

-- Trigger to update updated_at on vendors
CREATE TRIGGER IF NOT EXISTS update_vendors_timestamp 
AFTER UPDATE ON vendors
BEGIN
    UPDATE vendors SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- Trigger to update updated_at on devices
CREATE TRIGGER IF NOT EXISTS update_devices_timestamp 
AFTER UPDATE ON devices
BEGIN
    UPDATE devices SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- Trigger to update updated_at on drivers
CREATE TRIGGER IF NOT EXISTS update_drivers_timestamp 
AFTER UPDATE ON drivers
BEGIN
    UPDATE drivers SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;
