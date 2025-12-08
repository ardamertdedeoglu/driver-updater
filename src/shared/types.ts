// Driver Updater - Shared Types

// ==================== Driver Types ====================

export interface Driver {
  id: string;
  deviceName: string;
  manufacturer: string;
  hardwareId: string;
  version: string;
  date: string;
  deviceClass: DriverCategory;
  isSigned: boolean;
  infName?: string;
}

// Driver Store entry from DISM
export interface DriverStoreEntry {
  id: string;
  infName: string;
  className: string;
  provider: string;
  date: string;
  version: string;
  isInbox: boolean; // Windows built-in driver
}

// ==================== Runtime/Framework Types ====================

export type RuntimeCategory = 'java' | 'dotnet' | 'vcredist' | 'directx' | 'xna' | 'other';

export interface RuntimeInfo {
  id: string;
  name: string;
  category: RuntimeCategory;
  currentVersion: string;
  installedPath?: string;
  is64Bit: boolean;
}

export interface RuntimeUpdate {
  id: string;
  name: string;
  category: RuntimeCategory;
  currentVersion: string;
  availableVersion: string;
  downloadUrl: string;
  fileSize: number;
  releaseDate: string;
  description: string;
  is64Bit: boolean;
  icon: string;
}

export interface RuntimeScanResult {
  installed: RuntimeInfo[];
  updates: RuntimeUpdate[];
}

// Windows Update driver entry
export interface WindowsDriverUpdate {
  updateId: string;
  title: string;
  description: string;
  driverClass: string;
  driverManufacturer: string;
  driverModel: string;
  driverProvider: string;
  driverVerDate: string;
  isMandatory: boolean;
  isDownloaded: boolean;
  maxDownloadSize: number;
  version: string;
}

export interface WindowsUpdateResult {
  success: boolean;
  updates: WindowsDriverUpdate[];
  error?: string;
}

export type DriverCategory = 
  | 'gpu'
  | 'cpu'
  | 'audio'
  | 'network'
  | 'usb'
  | 'storage'
  | 'chipset'
  | 'other';

export interface ParsedHardwareId {
  vendorId: string;
  deviceId: string;
  subsystemId?: string;
  revision?: string;
  fullId: string;
}

// ==================== Update Types ====================

export interface DriverUpdate {
  currentDriver: Driver;
  availableVersion: string;
  releaseDate: string;
  downloadUrl: string;
  fileSize: number;
  sha256: string;
  isWhqlCertified: boolean;
  releaseNotes?: string;
}

export type UpdateStatus = 
  | 'up-to-date'
  | 'update-available'
  | 'checking'
  | 'error';

// ==================== Installation Types ====================

export interface InstallationResult {
  success: boolean;
  driverId: string;
  message: string;
  error?: string;
  rollbackPerformed?: boolean;
}

export interface InstallationProgress {
  stage: InstallationStage;
  progress: number; // 0-100
  message: string;
}

export type InstallationStage = 
  | 'downloading'
  | 'verifying-hash'
  | 'verifying-signature'
  | 'creating-backup'
  | 'creating-restore-point'
  | 'installing'
  | 'verifying-installation'
  | 'completed'
  | 'rolling-back'
  | 'failed';

// ==================== Security Types ====================

export interface HashVerificationResult {
  isValid: boolean;
  actualHash: string;
  expectedHash: string;
}

export interface SignatureVerificationResult {
  isValid: boolean;
  status: 'Valid' | 'NotSigned' | 'HashMismatch' | 'NotTrusted' | 'UnknownError' | 'Error';
  signerCertificate?: string;
  error?: string;
}

export interface SecurityCheckResult {
  hashValid: boolean;
  signatureValid: boolean;
  isSecure: boolean;
  details: {
    hash: HashVerificationResult;
    signature: SignatureVerificationResult;
  };
}

// ==================== Backup Types ====================

export interface BackupInfo {
  id: string;
  createdAt: string;
  path: string;
  driverCount: number;
  size: number;
}

export interface RestorePoint {
  sequenceNumber: number;
  description: string;
  creationTime: string;
}

// ==================== Database Types ====================

export interface Vendor {
  id: string; // VEN_XXXX
  name: string;
  website: string;
  scraperType: 'nvidia' | 'amd' | 'intel' | 'realtek' | 'generic';
}

export interface Device {
  id: number;
  vendorId: string;
  deviceId: string;
  subsystemId?: string;
  deviceName: string;
  category: DriverCategory;
}

export interface DriverRecord {
  id: number;
  deviceId: number;
  version: string;
  releaseDate: string;
  osVersion: string;
  architecture: 'x64' | 'x86' | 'arm64';
  downloadUrl: string;
  fileSize: number;
  checksumSha256: string;
  isWhqlCertified: boolean;
  isBeta: boolean;
  releaseNotes?: string;
}

export interface HardwareIdMapping {
  id: number;
  hardwareId: string;
  deviceId: number;
  priority: number;
}

// ==================== Scraper Types ====================

export interface ScrapeResult {
  vendor: string;
  drivers: ScrapedDriver[];
  scrapedAt: string;
  success: boolean;
  error?: string;
}

export interface ScrapedDriver {
  deviceName: string;
  deviceId: string;
  version: string;
  releaseDate: string;
  downloadUrl: string;
  fileSize?: number;
  sha256?: string;
  supportedOs: string[];
  isWhql?: boolean;
}

// ==================== IPC Types ====================

export interface IpcChannels {
  // Driver scanning
  'scan-drivers': () => Promise<Driver[]>;
  'get-driver-details': (hardwareId: string) => Promise<Driver | null>;
  
  // Update checking
  'check-updates': () => Promise<DriverUpdate[]>;
  'check-single-update': (driver: Driver) => Promise<DriverUpdate | null>;
  
  // Installation
  'install-driver': (update: DriverUpdate) => Promise<InstallationResult>;
  'install-progress': (callback: (progress: InstallationProgress) => void) => void;
  
  // Backup
  'create-backup': () => Promise<BackupInfo>;
  'list-backups': () => Promise<BackupInfo[]>;
  'restore-backup': (backupId: string) => Promise<boolean>;
  
  // System
  'is-admin': () => Promise<boolean>;
  'restart-as-admin': () => Promise<void>;
  'get-restore-points': () => Promise<RestorePoint[]>;
}

// ==================== UI State Types ====================

export interface AppState {
  drivers: Driver[];
  updates: DriverUpdate[];
  isScanning: boolean;
  isCheckingUpdates: boolean;
  installationProgress: InstallationProgress | null;
  error: string | null;
}

export type Tab = 'drivers' | 'updates' | 'backup' | 'settings';

export interface Settings {
  autoCheckUpdates: boolean;
  checkInterval: 'daily' | 'weekly' | 'monthly';
  createRestorePoint: boolean;
  backupBeforeInstall: boolean;
  onlyWhqlDrivers: boolean;
}
