import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DriversPage } from './components/DriversPage';
import { UpdatesPage } from './components/UpdatesPage';
import { BackupPage } from './components/BackupPage';
import { SettingsPage } from './components/SettingsPage';
import { AdminWarning } from './components/AdminWarning';
import type { Tab, Driver, DriverUpdate, InstallationProgress, DriverStoreEntry, WindowsUpdateResult } from '../shared/types';

// Electron API interface
declare global {
  interface Window {
    electronAPI: {
      scanDrivers: () => Promise<Driver[]>;
      getDriverDetails: (hardwareId: string) => Promise<Driver | null>;
      checkUpdates: () => Promise<DriverUpdate[]>;
      checkSingleUpdate: (driver: Driver) => Promise<DriverUpdate | null>;
      installDriver: (update: DriverUpdate) => Promise<any>;
      onInstallProgress: (callback: (progress: InstallationProgress) => void) => void;
      removeInstallProgressListener: () => void;
      createBackup: () => Promise<any>;
      listBackups: () => Promise<any[]>;
      restoreBackup: (backupId: string) => Promise<boolean>;
      isAdmin: () => Promise<boolean>;
      restartAsAdmin: () => Promise<void>;
      getRestorePoints: () => Promise<any[]>;
      getAppVersion: () => Promise<string>;
      // Driver Store (DISM)
      scanDriverStore: () => Promise<DriverStoreEntry[]>;
      getDriverStoreStats: () => Promise<any>;
      // Windows Update
      checkWindowsUpdates: () => Promise<WindowsUpdateResult>;
      installWindowsUpdate: (updateId: string) => Promise<{ success: boolean; error?: string }>;
      installAllWindowsUpdates: () => Promise<{ success: boolean; installed: number; failed: number; error?: string }>;
      getWindowsUpdateHistory: () => Promise<any[]>;
    };
  }
}

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('drivers');
  const [isAdmin, setIsAdmin] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [updates, setUpdates] = useState<DriverUpdate[]>([]);
  const [installProgress, setInstallProgress] = useState<InstallationProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Check admin status on mount
  useEffect(() => {
    console.log('App mounted, electronAPI available:', !!window.electronAPI);
    checkAdminStatus();
    loadDrivers();
  }, []);

  // Listen for install progress
  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.onInstallProgress((progress) => {
        setInstallProgress(progress);
        if (progress.stage === 'completed' || progress.stage === 'failed') {
          setTimeout(() => setInstallProgress(null), 3000);
        }
      });

      return () => {
        window.electronAPI.removeInstallProgressListener();
      };
    }
  }, []);

  const checkAdminStatus = async () => {
    try {
      if (window.electronAPI) {
        const admin = await window.electronAPI.isAdmin();
        setIsAdmin(admin);
      }
    } catch {
      setIsAdmin(false);
    }
  };

  const loadDrivers = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      if (window.electronAPI) {
        console.log('Calling scanDrivers via electronAPI...');
        const driverList = await window.electronAPI.scanDrivers();
        console.log('Received drivers:', driverList?.length || 0);
        setDrivers(driverList);
      } else {
        console.log('electronAPI not available, using mock data');
        // Mock data for development
        setDrivers(getMockDrivers());
      }
    } catch (err) {
      setError('Sürücüler yüklenirken hata oluştu');
      console.error('Error loading drivers:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const checkUpdates = async () => {
    setIsLoading(true);
    setError(null);

    try {
      if (window.electronAPI) {
        console.log('Calling checkUpdates via electronAPI...');
        const updateList = await window.electronAPI.checkUpdates();
        console.log('Received updates:', updateList?.length || 0, updateList);
        setUpdates(updateList);
      } else {
        console.log('electronAPI not available, using mock updates');
        // Mock data for development
        setUpdates(getMockUpdates());
      }
    } catch (err) {
      setError('Güncellemeler kontrol edilirken hata oluştu');
      console.error('Error checking updates:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestartAsAdmin = async () => {
    try {
      if (window.electronAPI) {
        await window.electronAPI.restartAsAdmin();
      }
    } catch (err) {
      setError('Yönetici olarak yeniden başlatılamadı');
    }
  };

  const renderPage = () => {
    switch (activeTab) {
      case 'drivers':
        return (
          <DriversPage
            drivers={drivers}
            isLoading={isLoading}
            onRefresh={loadDrivers}
            isAdmin={isAdmin}
          />
        );
      case 'updates':
        return (
          <UpdatesPage
            updates={updates}
            isLoading={isLoading}
            installProgress={installProgress}
            onCheckUpdates={checkUpdates}
            isAdmin={isAdmin}
          />
        );
      case 'backup':
        return <BackupPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return null;
    }
  };

  return (
    <div className="flex h-screen bg-dark-300">
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} updateCount={updates.length} />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          title={getTabTitle(activeTab)} 
          onRefresh={activeTab === 'drivers' ? loadDrivers : activeTab === 'updates' ? checkUpdates : undefined}
          isLoading={isLoading}
        />
        
        <main className="flex-1 overflow-y-auto p-6">
          {!isAdmin && <AdminWarning onRestartAsAdmin={handleRestartAsAdmin} />}
          
          {error && (
            <div className="mb-4 p-4 bg-red-500/20 border border-red-500/50 rounded-lg text-red-400">
              {error}
            </div>
          )}
          
          {renderPage()}
        </main>
      </div>
    </div>
  );
}

function getTabTitle(tab: Tab): string {
  const titles: Record<Tab, string> = {
    drivers: 'Yüklü Sürücüler',
    updates: 'Güncellemeler',
    backup: 'Yedekleme',
    settings: 'Ayarlar',
  };
  return titles[tab];
}

// Mock data for development
function getMockDrivers(): Driver[] {
  return [
    {
      id: '1',
      deviceName: 'NVIDIA GeForce RTX 4070',
      manufacturer: 'NVIDIA',
      hardwareId: 'PCI\\VEN_10DE&DEV_2786',
      version: '546.33',
      date: '2024-11-15',
      deviceClass: 'gpu',
      isSigned: true,
    },
    {
      id: '2',
      deviceName: 'Intel Wi-Fi 6 AX201',
      manufacturer: 'Intel',
      hardwareId: 'PCI\\VEN_8086&DEV_2723',
      version: '22.230.0',
      date: '2024-10-20',
      deviceClass: 'network',
      isSigned: true,
    },
    {
      id: '3',
      deviceName: 'Realtek High Definition Audio',
      manufacturer: 'Realtek',
      hardwareId: 'PCI\\VEN_10EC&DEV_0887',
      version: '6.0.9235.1',
      date: '2024-09-10',
      deviceClass: 'audio',
      isSigned: true,
    },
  ];
}

function getMockUpdates(): DriverUpdate[] {
  return [
    {
      currentDriver: getMockDrivers()[0],
      availableVersion: '560.94',
      releaseDate: '2024-12-01',
      downloadUrl: 'https://nvidia.com/download/...',
      fileSize: 734003200,
      sha256: 'abc123...',
      isWhqlCertified: true,
    },
  ];
}

export default App;
