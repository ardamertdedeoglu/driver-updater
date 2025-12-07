"use strict";
// Driver Updater - Constants
Object.defineProperty(exports, "__esModule", { value: true });
exports.SECURITY = exports.CACHE = exports.INSTALLATION = exports.PS_SCRIPTS = exports.PATHS = exports.INTEL_API = exports.AMD_API = exports.NVIDIA_API = exports.CATEGORY_ICONS = exports.CATEGORY_LABELS = exports.DEVICE_CLASSES = exports.VENDORS = void 0;
// ==================== Vendor IDs ====================
exports.VENDORS = {
    '10DE': { name: 'NVIDIA', type: 'gpu', scraper: 'nvidia' },
    '1002': { name: 'AMD', type: 'gpu', scraper: 'amd' },
    '8086': { name: 'Intel', type: 'multi', scraper: 'intel' },
    '10EC': { name: 'Realtek', type: 'audio', scraper: 'realtek' },
    '14E4': { name: 'Broadcom', type: 'network', scraper: 'generic' },
    '168C': { name: 'Qualcomm Atheros', type: 'network', scraper: 'generic' },
    '1969': { name: 'Qualcomm Atheros', type: 'network', scraper: 'generic' },
    '8087': { name: 'Intel', type: 'bluetooth', scraper: 'intel' },
};
// ==================== Device Class GUIDs ====================
exports.DEVICE_CLASSES = {
    '{4d36e968-e325-11ce-bfc1-08002be10318}': 'gpu', // Display
    '{4d36e96c-e325-11ce-bfc1-08002be10318}': 'audio', // Media
    '{4d36e972-e325-11ce-bfc1-08002be10318}': 'network', // Net
    '{4d36e97d-e325-11ce-bfc1-08002be10318}': 'chipset', // System
    '{36fc9e60-c465-11cf-8056-444553540000}': 'usb', // USB
    '{4d36e967-e325-11ce-bfc1-08002be10318}': 'storage', // DiskDrive
    '{71a27cdd-812a-11d0-bec7-08002be2092f}': 'storage', // Volume
    '{4d36e97b-e325-11ce-bfc1-08002be10318}': 'storage', // SCSIAdapter
};
// ==================== Category Labels ====================
exports.CATEGORY_LABELS = {
    gpu: 'Ekran Kartı',
    cpu: 'İşlemci',
    audio: 'Ses',
    network: 'Ağ',
    usb: 'USB',
    storage: 'Depolama',
    chipset: 'Yonga Seti',
    other: 'Diğer',
};
exports.CATEGORY_ICONS = {
    gpu: '🎮',
    cpu: '💻',
    audio: '🔊',
    network: '🌐',
    usb: '🔌',
    storage: '💾',
    chipset: '🔧',
    other: '📦',
};
// ==================== Scraper Endpoints ====================
exports.NVIDIA_API = {
    lookupValues: 'https://www.nvidia.com/Download/API/lookupValueSearch.aspx',
    processDriver: 'https://www.nvidia.com/Download/processDriver.aspx',
    driverResults: 'https://www.nvidia.com/Download/driverResults.aspx',
};
exports.AMD_API = {
    products: 'https://www.amd.com/en/support',
    drivers: 'https://www.amd.com/en/support/download/drivers.html',
};
exports.INTEL_API = {
    downloadCenter: 'https://downloadcenter.intel.com',
    search: 'https://www.intel.com/content/www/us/en/search.html',
};
// ==================== Paths ====================
exports.PATHS = {
    driverStore: 'C:\\Windows\\System32\\DriverStore\\FileRepository',
    backupDir: 'C:\\DriverUpdaterBackups',
    tempDir: 'C:\\DriverUpdaterTemp',
    database: 'driver-database.sqlite',
};
// ==================== PowerShell Scripts ====================
exports.PS_SCRIPTS = {
    getDrivers: `
    Get-WmiObject Win32_PnPSignedDriver | 
    Where-Object { $_.DeviceName -ne $null } |
    Select-Object DeviceName, DriverVersion, Manufacturer, HardwareID, DriverDate, DeviceClass, IsSigned, InfName |
    ConvertTo-Json -Depth 3
  `,
    getGPU: `
    Get-WmiObject Win32_VideoController | 
    Select-Object Name, DriverVersion, AdapterRAM, DriverDate, PNPDeviceID |
    ConvertTo-Json
  `,
    checkSignature: (path) => `
    $sig = Get-AuthenticodeSignature "${path}"
    @{
      Status = $sig.Status.ToString()
      SignerCertificate = $sig.SignerCertificate.Subject
      IsValid = ($sig.Status -eq 'Valid')
    } | ConvertTo-Json
  `,
    createRestorePoint: (description) => `
    Enable-ComputerRestore -Drive "C:\\"
    Checkpoint-Computer -Description "${description}" -RestorePointType "DEVICE_DRIVER_INSTALL"
  `,
    getRestorePoints: `
    Get-ComputerRestorePoint | 
    Select-Object SequenceNumber, Description, CreationTime |
    ConvertTo-Json
  `,
    checkDeviceErrors: `
    Get-PnpDevice | 
    Where-Object { $_.Status -eq 'Error' } |
    Select-Object FriendlyName, InstanceId, Status, Problem |
    ConvertTo-Json
  `,
};
// ==================== Installation ====================
exports.INSTALLATION = {
    maxRetries: 3,
    downloadTimeout: 300000, // 5 minutes
    verificationTimeout: 30000, // 30 seconds
    rollbackTimeout: 60000, // 1 minute
};
// ==================== Cache ====================
exports.CACHE = {
    scrapeCacheDuration: 24 * 60 * 60 * 1000, // 24 hours in ms
    updateCheckInterval: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
};
// ==================== Security ====================
exports.SECURITY = {
    trustedVendors: ['10DE', '1002', '8086', '10EC'],
    requiredProtocol: 'https:',
    allowUnsignedDrivers: false,
};
