// Driver Updater - Constants

// ==================== Vendor IDs ====================

export const VENDORS: Record<string, { name: string; type: string; scraper: string }> = {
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

export const DEVICE_CLASSES: Record<string, string> = {
  '{4d36e968-e325-11ce-bfc1-08002be10318}': 'gpu',      // Display
  '{4d36e96c-e325-11ce-bfc1-08002be10318}': 'audio',    // Media
  '{4d36e972-e325-11ce-bfc1-08002be10318}': 'network',  // Net
  '{4d36e97d-e325-11ce-bfc1-08002be10318}': 'chipset',  // System
  '{36fc9e60-c465-11cf-8056-444553540000}': 'usb',      // USB
  '{4d36e967-e325-11ce-bfc1-08002be10318}': 'storage',  // DiskDrive
  '{71a27cdd-812a-11d0-bec7-08002be2092f}': 'storage',  // Volume
  '{4d36e97b-e325-11ce-bfc1-08002be10318}': 'storage',  // SCSIAdapter
};

// ==================== Category Labels ====================

export const CATEGORY_LABELS: Record<string, string> = {
  gpu: 'Ekran Kartı',
  cpu: 'İşlemci',
  audio: 'Ses',
  network: 'Ağ',
  usb: 'USB',
  storage: 'Depolama',
  chipset: 'Yonga Seti',
  other: 'Diğer',
};

export const CATEGORY_ICONS: Record<string, string> = {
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

export const NVIDIA_API = {
  lookupValues: 'https://www.nvidia.com/Download/API/lookupValueSearch.aspx',
  processDriver: 'https://www.nvidia.com/Download/processDriver.aspx',
  driverResults: 'https://www.nvidia.com/Download/driverResults.aspx',
};

export const AMD_API = {
  products: 'https://www.amd.com/en/support',
  drivers: 'https://www.amd.com/en/support/download/drivers.html',
};

export const INTEL_API = {
  downloadCenter: 'https://downloadcenter.intel.com',
  search: 'https://www.intel.com/content/www/us/en/search.html',
};

// ==================== Paths ====================

export const PATHS = {
  driverStore: 'C:\\Windows\\System32\\DriverStore\\FileRepository',
  backupDir: 'C:\\DriverUpdaterBackups',
  tempDir: 'C:\\DriverUpdaterTemp',
  database: 'driver-database.sqlite',
};

// ==================== PowerShell Scripts ====================

export const PS_SCRIPTS = {
  getDrivers: 
    'Get-WmiObject Win32_PnPSignedDriver | ' +
    'Where-Object { $_.DeviceName -ne $null } | ' +
    'Select-Object DeviceName, DriverVersion, Manufacturer, HardwareID, DriverDate, DeviceClass, IsSigned, InfName | ' +
    'ConvertTo-Json -Depth 3',
  
  getGPU: 
    'Get-WmiObject Win32_VideoController | ' +
    'Select-Object Name, DriverVersion, AdapterRAM, DriverDate, PNPDeviceID | ' +
    'ConvertTo-Json',
  
  checkSignature: (path: string) => 
    '$sig = Get-AuthenticodeSignature "' + path + '"; ' +
    '@{ Status = $sig.Status.ToString(); SignerCertificate = $sig.SignerCertificate.Subject; IsValid = ($sig.Status -eq "Valid") } | ConvertTo-Json',
  
  createRestorePoint: (description: string) => 
    'Enable-ComputerRestore -Drive "C:\\"; ' +
    'Checkpoint-Computer -Description "' + description + '" -RestorePointType "DEVICE_DRIVER_INSTALL"',
  
  getRestorePoints: 
    'Get-ComputerRestorePoint | ' +
    'Select-Object SequenceNumber, Description, CreationTime | ' +
    'ConvertTo-Json',
  
  checkDeviceErrors: 
    'Get-PnpDevice | ' +
    'Where-Object { $_.Status -eq "Error" } | ' +
    'Select-Object FriendlyName, InstanceId, Status, Problem | ' +
    'ConvertTo-Json',
  
  // DISM command to get all drivers from Driver Store
  getDriverStore:
    '$output = dism /online /get-drivers /all /format:table 2>&1; ' +
    '$lines = $output -split "`n" | Where-Object { $_ -match "oem\\d+\\.inf" }; ' +
    '$drivers = @(); ' +
    'foreach ($line in $lines) { ' +
    '  $parts = $line -split "\\s{2,}"; ' +
    '  if ($parts.Count -ge 4) { ' +
    '    $drivers += @{ ' +
    '      InfName = $parts[0].Trim(); ' +
    '      ClassName = $parts[1].Trim(); ' +
    '      Provider = $parts[2].Trim(); ' +
    '      Date = $parts[3].Trim(); ' +
    '      Version = if ($parts.Count -ge 5) { $parts[4].Trim() } else { "" } ' +
    '    } ' +
    '  } ' +
    '}; ' +
    '$drivers | ConvertTo-Json -Depth 3',
};

// ==================== Installation ====================

export const INSTALLATION = {
  maxRetries: 3,
  downloadTimeout: 300000, // 5 minutes
  verificationTimeout: 30000, // 30 seconds
  rollbackTimeout: 60000, // 1 minute
};

// ==================== Cache ====================

export const CACHE = {
  scrapeCacheDuration: 24 * 60 * 60 * 1000, // 24 hours in ms
  updateCheckInterval: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
};

// ==================== Security ====================

export const SECURITY = {
  trustedVendors: ['10DE', '1002', '8086', '10EC'],
  requiredProtocol: 'https:',
  allowUnsignedDrivers: false,
};
