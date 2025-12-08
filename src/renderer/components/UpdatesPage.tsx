import React, { useState, useEffect } from 'react';
import type { DriverUpdate, InstallationProgress, WindowsDriverUpdate, WindowsUpdateResult, RuntimeUpdate, RuntimeScanResult } from '../../shared/types';
import { ProgressBar } from './ProgressBar';

interface UpdatesPageProps {
  updates: DriverUpdate[];
  isLoading: boolean;
  installProgress: InstallationProgress | null;
  onCheckUpdates: () => void;
  isAdmin?: boolean;
}

type TabType = 'vendor' | 'windows' | 'runtime';

export function UpdatesPage({
  updates,
  isLoading,
  installProgress,
  onCheckUpdates,
  isAdmin = true,
}: UpdatesPageProps) {
  const [activeTab, setActiveTab] = useState<TabType>('vendor');
  const [installingId, setInstallingId] = useState<string | null>(null);
  
  // Windows Update state
  const [windowsUpdates, setWindowsUpdates] = useState<WindowsDriverUpdate[]>([]);
  const [windowsLoading, setWindowsLoading] = useState(false);
  const [windowsError, setWindowsError] = useState<string | null>(null);
  const [windowsLastChecked, setWindowsLastChecked] = useState<string | null>(null);
  const [installingWindowsUpdate, setInstallingWindowsUpdate] = useState<string | null>(null);
  
  // Runtime Updates state (Java, VC++, .NET, XNA)
  const [runtimeUpdates, setRuntimeUpdates] = useState<RuntimeUpdate[]>([]);
  const [runtimeLoading, setRuntimeLoading] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [installingRuntimeUpdate, setInstallingRuntimeUpdate] = useState<string | null>(null);

  // Load Windows Updates when switching to that tab
  useEffect(() => {
    if (activeTab === 'windows' && windowsUpdates.length === 0 && !windowsLoading && isAdmin) {
      checkWindowsUpdates();
    }
  }, [activeTab, isAdmin]);

  // Load Runtime Updates when switching to that tab
  useEffect(() => {
    if (activeTab === 'runtime' && runtimeUpdates.length === 0 && !runtimeLoading) {
      checkRuntimeUpdates();
    }
  }, [activeTab]);

  const checkWindowsUpdates = async () => {
    setWindowsLoading(true);
    setWindowsError(null);
    try {
      if (window.electronAPI) {
        const result: WindowsUpdateResult = await window.electronAPI.checkWindowsUpdates();
        if (result.success) {
          setWindowsUpdates(result.updates);
          setWindowsLastChecked(new Date().toISOString());
        }
        if (result.error) {
          setWindowsError(result.error);
        }
      }
    } catch (error) {
      console.error('Error checking Windows updates:', error);
      setWindowsError(error instanceof Error ? error.message : 'Windows Update kontrol edilemedi');
    } finally {
      setWindowsLoading(false);
    }
  };

  const checkRuntimeUpdates = async () => {
    setRuntimeLoading(true);
    setRuntimeError(null);
    try {
      if (window.electronAPI) {
        const result: RuntimeScanResult = await window.electronAPI.scanRuntimeUpdates();
        setRuntimeUpdates(result.updates);
      }
    } catch (error) {
      console.error('Error checking runtime updates:', error);
      setRuntimeError(error instanceof Error ? error.message : 'Runtime güncellemeleri kontrol edilemedi');
    } finally {
      setRuntimeLoading(false);
    }
  };

  const handleInstallRuntimeUpdate = async (update: RuntimeUpdate) => {
    setInstallingRuntimeUpdate(update.id);
    try {
      if (window.electronAPI) {
        const result = await window.electronAPI.installRuntimeUpdate(update);
        if (result.success) {
          setRuntimeUpdates(prev => prev.filter(u => u.id !== update.id));
        } else {
          setRuntimeError(result.error || 'Yükleme başarısız');
        }
      }
    } catch (error) {
      console.error('Runtime update installation failed:', error);
      setRuntimeError(error instanceof Error ? error.message : 'Yükleme başarısız');
    } finally {
      setInstallingRuntimeUpdate(null);
    }
  };

  const handleInstall = async (update: DriverUpdate) => {
    setInstallingId(update.currentDriver.id);
    
    try {
      if (window.electronAPI) {
        await window.electronAPI.installDriver(update);
      }
    } catch (error) {
      console.error('Installation failed:', error);
    } finally {
      setInstallingId(null);
    }
  };

  const handleInstallWindowsUpdate = async (updateId: string) => {
    setInstallingWindowsUpdate(updateId);
    try {
      if (window.electronAPI) {
        const result = await window.electronAPI.installWindowsUpdate(updateId);
        if (result.success) {
          // Remove from list after successful installation
          setWindowsUpdates(prev => prev.filter(u => u.updateId !== updateId));
        } else {
          setWindowsError(result.error || 'Yükleme başarısız');
        }
      }
    } catch (error) {
      console.error('Windows update installation failed:', error);
      setWindowsError(error instanceof Error ? error.message : 'Yükleme başarısız');
    } finally {
      setInstallingWindowsUpdate(null);
    }
  };

  const handleInstallAllWindowsUpdates = async () => {
    setWindowsLoading(true);
    try {
      if (window.electronAPI) {
        const result = await window.electronAPI.installAllWindowsUpdates();
        if (result.success) {
          setWindowsUpdates([]);
        }
        if (result.error) {
          setWindowsError(result.error);
        }
      }
    } catch (error) {
      console.error('Bulk installation failed:', error);
      setWindowsError(error instanceof Error ? error.message : 'Toplu yükleme başarısız');
    } finally {
      setWindowsLoading(false);
    }
  };

  const formatSize = (bytes: number): string => {
    if (!bytes) return 'Bilinmiyor';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const totalUpdates = updates.length + windowsUpdates.length;

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="flex border-b border-gray-700">
        <button
          onClick={() => setActiveTab('vendor')}
          className={`px-6 py-3 font-medium transition-colors relative ${
            activeTab === 'vendor'
              ? 'text-primary-400'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <span>🏭</span>
            Üretici Güncellemeleri
            {updates.length > 0 && (
              <span className="px-2 py-0.5 text-xs bg-green-500/20 text-green-400 rounded-full">
                {updates.length}
              </span>
            )}
          </span>
          {activeTab === 'vendor' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-500" />
          )}
        </button>
        
        <button
          onClick={() => setActiveTab('windows')}
          className={`px-6 py-3 font-medium transition-colors relative ${
            activeTab === 'windows'
              ? 'text-primary-400'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <span>🪟</span>
            Windows Update
            {windowsUpdates.length > 0 && (
              <span className="px-2 py-0.5 text-xs bg-blue-500/20 text-blue-400 rounded-full">
                {windowsUpdates.length}
              </span>
            )}
          </span>
          {activeTab === 'windows' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-500" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('runtime')}
          className={`px-6 py-3 font-medium transition-colors relative ${
            activeTab === 'runtime'
              ? 'text-primary-400'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <span>🎮</span>
            Game Drivers
            {runtimeUpdates.length > 0 && (
              <span className="px-2 py-0.5 text-xs bg-purple-500/20 text-purple-400 rounded-full">
                {runtimeUpdates.length}
              </span>
            )}
          </span>
          {activeTab === 'runtime' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-500" />
          )}
        </button>
      </div>

      {/* Admin Warning */}
      {!isAdmin && activeTab !== 'runtime' && (
        <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
          <p className="text-sm text-yellow-300">
            <span className="font-semibold">⚠️ Uyarı:</span> Sürücü güncellemelerini yüklemek için yönetici yetkileri gereklidir.
          </p>
        </div>
      )}

      {/* Tab Content */}
      {activeTab === 'vendor' ? (
        <VendorUpdatesTab
          updates={updates}
          isLoading={isLoading}
          installProgress={installProgress}
          installingId={installingId}
          onCheckUpdates={onCheckUpdates}
          onInstall={handleInstall}
          formatSize={formatSize}
          isAdmin={isAdmin}
        />
      ) : activeTab === 'windows' ? (
        <WindowsUpdatesTab
          updates={windowsUpdates}
          isLoading={windowsLoading}
          error={windowsError}
          lastChecked={windowsLastChecked}
          installingId={installingWindowsUpdate}
          onCheckUpdates={checkWindowsUpdates}
          onInstall={handleInstallWindowsUpdate}
          onInstallAll={handleInstallAllWindowsUpdates}
          formatSize={formatSize}
          isAdmin={isAdmin}
        />
      ) : (
        <RuntimeUpdatesTab
          updates={runtimeUpdates}
          isLoading={runtimeLoading}
          error={runtimeError}
          installingId={installingRuntimeUpdate}
          onCheckUpdates={checkRuntimeUpdates}
          onInstall={handleInstallRuntimeUpdate}
          formatSize={formatSize}
        />
      )}
    </div>
  );
}

// ==================== Vendor Updates Tab ====================

interface VendorUpdatesTabProps {
  updates: DriverUpdate[];
  isLoading: boolean;
  installProgress: InstallationProgress | null;
  installingId: string | null;
  onCheckUpdates: () => void;
  onInstall: (update: DriverUpdate) => void;
  formatSize: (bytes: number) => string;
  isAdmin: boolean;
}

function VendorUpdatesTab({
  updates,
  isLoading,
  installProgress,
  installingId,
  onCheckUpdates,
  onInstall,
  formatSize,
  isAdmin,
}: VendorUpdatesTabProps) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="spinner mx-auto mb-4"></div>
          <p className="text-gray-400">Güncellemeler kontrol ediliyor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Info box */}
      <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg">
        <p className="text-sm text-green-300">
          <span className="font-semibold">🏭 Üretici Güncellemeleri:</span> NVIDIA, AMD ve Intel gibi üreticilerin resmi sitelerinden alınan en son sürücü versiyonları.
        </p>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">
            {updates.length > 0
              ? `${updates.length} Güncelleme Mevcut`
              : 'Tüm Sürücüler Güncel'}
          </h3>
        </div>

        <button onClick={onCheckUpdates} className="btn btn-primary">
          🔍 Güncellemeleri Kontrol Et
        </button>
      </div>

      {/* Installation progress */}
      {installProgress && (
        <div className="glass rounded-lg p-6">
          <h4 className="font-medium text-white mb-4">Yükleme Durumu</h4>
          <ProgressBar progress={installProgress} />
        </div>
      )}

      {/* Updates list */}
      {updates.length === 0 ? (
        <div className="text-center py-16">
          <div className="text-6xl mb-4">✅</div>
          <h3 className="text-xl font-semibold text-white mb-2">
            Üretici Güncellemesi Yok
          </h3>
          <p className="text-gray-400">
            NVIDIA, AMD ve Intel sürücüleriniz güncel.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {updates.map((update) => (
            <VendorUpdateCard
              key={update.currentDriver.id}
              update={update}
              isInstalling={installingId === update.currentDriver.id}
              installProgress={
                installingId === update.currentDriver.id ? installProgress : null
              }
              onInstall={() => onInstall(update)}
              formatSize={formatSize}
              isAdmin={isAdmin}
            />
          ))}
        </div>
      )}

      {/* Install all button */}
      {updates.length > 1 && (
        <div className="flex justify-center pt-4">
          <button 
            className="btn btn-primary text-lg px-8 py-3 disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={!isAdmin}
            title={!isAdmin ? 'Yönetici yetkileri gerekli' : undefined}
          >
            ⬇️ Tümünü Güncelle ({updates.length})
          </button>
        </div>
      )}
    </div>
  );
}

// ==================== Windows Updates Tab ====================

interface WindowsUpdatesTabProps {
  updates: WindowsDriverUpdate[];
  isLoading: boolean;
  error: string | null;
  lastChecked: string | null;
  installingId: string | null;
  onCheckUpdates: () => void;
  onInstall: (updateId: string) => void;
  onInstallAll: () => void;
  formatSize: (bytes: number) => string;
  isAdmin: boolean;
}

function WindowsUpdatesTab({
  updates,
  isLoading,
  error,
  lastChecked,
  installingId,
  onCheckUpdates,
  onInstall,
  onInstallAll,
  formatSize,
  isAdmin,
}: WindowsUpdatesTabProps) {
  if (!isAdmin) {
    return (
      <div className="text-center py-12">
        <p className="text-6xl mb-4">🔒</p>
        <h3 className="text-xl font-semibold text-gray-200 mb-2">Yönetici Yetkileri Gerekli</h3>
        <p className="text-gray-400 mb-4">
          Windows Update'i kontrol etmek için yönetici yetkileri gerekiyor.
        </p>
        <button
          onClick={() => window.electronAPI?.restartAsAdmin()}
          className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
        >
          Yönetici Olarak Yeniden Başlat
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="spinner mx-auto mb-4"></div>
          <p className="text-gray-400">Windows Update kontrol ediliyor...</p>
          <p className="text-gray-500 text-sm mt-2">Bu işlem biraz zaman alabilir</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Info box */}
      <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
        <p className="text-sm text-blue-300">
          <span className="font-semibold">🪟 Windows Update:</span> Microsoft'un sürücü kataloğundan gelen güncellemeler. 
          SteelSeries, Logitech gibi 3. parti üreticilerin sürücülerini de içerir.
        </p>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">
            {updates.length > 0
              ? `${updates.length} Windows Güncellemesi`
              : 'Windows Güncellemesi Yok'}
          </h3>
          {lastChecked && (
            <p className="text-sm text-gray-400 mt-1">
              Son kontrol: {new Date(lastChecked).toLocaleString('tr-TR')}
            </p>
          )}
        </div>

        <button onClick={onCheckUpdates} className="btn btn-primary">
          🔍 Windows Update Kontrol Et
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
          <p className="text-sm text-red-300">
            <span className="font-semibold">❌ Hata:</span> {error}
          </p>
        </div>
      )}

      {/* Updates list */}
      {updates.length === 0 ? (
        <div className="text-center py-16">
          <div className="text-6xl mb-4">✅</div>
          <h3 className="text-xl font-semibold text-white mb-2">
            Windows Güncellemesi Yok
          </h3>
          <p className="text-gray-400">
            Microsoft kataloğunda bekleyen sürücü güncellemesi bulunamadı.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {updates.map((update) => (
            <WindowsUpdateCard
              key={update.updateId}
              update={update}
              isInstalling={installingId === update.updateId}
              onInstall={() => onInstall(update.updateId)}
              formatSize={formatSize}
            />
          ))}
        </div>
      )}

      {/* Install all button */}
      {updates.length > 1 && (
        <div className="flex justify-center pt-4">
          <button 
            onClick={onInstallAll}
            className="btn btn-primary text-lg px-8 py-3"
          >
            🪟 Tümünü Yükle ({updates.length})
          </button>
        </div>
      )}
    </div>
  );
}

// ==================== Card Components ====================

interface VendorUpdateCardProps {
  update: DriverUpdate;
  isInstalling: boolean;
  installProgress: InstallationProgress | null;
  onInstall: () => void;
  formatSize: (bytes: number) => string;
  isAdmin: boolean;
}

function VendorUpdateCard({
  update,
  isInstalling,
  installProgress,
  onInstall,
  formatSize,
  isAdmin,
}: VendorUpdateCardProps) {
  const { currentDriver, availableVersion, releaseDate, fileSize, isWhqlCertified } = update;

  return (
    <div className="glass rounded-lg p-6 card-hover">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-green-600/20 rounded-lg flex items-center justify-center text-2xl">
              🏭
            </div>
            <div>
              <h4 className="font-semibold text-white">{currentDriver.deviceName}</h4>
              <p className="text-sm text-gray-400">{currentDriver.manufacturer}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 mt-4">
            <div className="flex items-center gap-2">
              <span className="text-gray-500 text-sm">Mevcut:</span>
              <span className="px-2 py-1 bg-gray-700 rounded text-sm font-mono">
                v{currentDriver.version}
              </span>
            </div>
            <span className="text-gray-500">→</span>
            <div className="flex items-center gap-2">
              <span className="text-gray-500 text-sm">Yeni:</span>
              <span className="px-2 py-1 bg-green-500/20 text-green-400 rounded text-sm font-mono">
                v{availableVersion}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 mt-3 text-sm text-gray-400">
            <span>📅 {releaseDate}</span>
            <span>📦 {formatSize(fileSize)}</span>
            {isWhqlCertified && (
              <span className="badge badge-success">✓ WHQL</span>
            )}
          </div>
        </div>

        <div className="ml-4">
          {isInstalling ? (
            <div className="w-32">
              <div className="spinner mx-auto"></div>
              <p className="text-xs text-gray-400 text-center mt-2">
                {installProgress?.message || 'Yükleniyor...'}
              </p>
            </div>
          ) : (
            <button
              onClick={onInstall}
              disabled={!isAdmin}
              className="btn btn-primary whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              title={!isAdmin ? 'Yönetici yetkileri gerekli' : undefined}
            >
              {isAdmin ? '⬇️ Güncelle' : '🔒 Güncelle'}
            </button>
          )}
        </div>
      </div>

      {isInstalling && installProgress && (
        <div className="mt-4 pt-4 border-t border-gray-700/50">
          <ProgressBar progress={installProgress} />
        </div>
      )}
    </div>
  );
}

interface WindowsUpdateCardProps {
  update: WindowsDriverUpdate;
  isInstalling: boolean;
  onInstall: () => void;
  formatSize: (bytes: number) => string;
}

function WindowsUpdateCard({
  update,
  isInstalling,
  onInstall,
  formatSize,
}: WindowsUpdateCardProps) {
  return (
    <div className="glass rounded-lg p-6 card-hover">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-blue-600/20 rounded-lg flex items-center justify-center text-2xl">
              🪟
            </div>
            <div>
              <h4 className="font-semibold text-white">{update.title}</h4>
              <p className="text-sm text-gray-400">{update.driverManufacturer}</p>
            </div>
          </div>

          {update.description && (
            <p className="text-sm text-gray-400 mt-3 line-clamp-2">
              {update.description}
            </p>
          )}

          <div className="flex items-center gap-4 mt-3 text-sm text-gray-400">
            {update.version && (
              <span className="px-2 py-1 bg-blue-500/20 text-blue-400 rounded text-sm font-mono">
                v{update.version}
              </span>
            )}
            {update.driverVerDate && <span>📅 {update.driverVerDate}</span>}
            <span>📦 {formatSize(update.maxDownloadSize)}</span>
            {update.isMandatory && (
              <span className="badge badge-warning">Zorunlu</span>
            )}
            {update.driverClass && (
              <span className="text-xs bg-gray-700 px-2 py-0.5 rounded">
                {update.driverClass}
              </span>
            )}
          </div>
        </div>

          <div className="ml-4">
          {isInstalling ? (
            <div className="w-32">
              <div className="spinner mx-auto"></div>
              <p className="text-xs text-gray-400 text-center mt-2">Yükleniyor...</p>
            </div>
          ) : (
            <button onClick={onInstall} className="btn btn-primary whitespace-nowrap">
              🪟 Yükle
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ==================== Runtime Updates Tab ====================

interface RuntimeUpdatesTabProps {
  updates: RuntimeUpdate[];
  isLoading: boolean;
  error: string | null;
  installingId: string | null;
  onCheckUpdates: () => void;
  onInstall: (update: RuntimeUpdate) => void;
  formatSize: (bytes: number) => string;
}

function RuntimeUpdatesTab({
  updates,
  isLoading,
  error,
  installingId,
  onCheckUpdates,
  onInstall,
  formatSize,
}: RuntimeUpdatesTabProps) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="spinner mx-auto mb-4"></div>
          <p className="text-gray-400">Java, VC++, .NET, XNA taranıyor...</p>
          <p className="text-gray-500 text-sm mt-2">Yüklü runtime'lar kontrol ediliyor</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Info box */}
      <div className="p-4 bg-purple-500/10 border border-purple-500/30 rounded-lg">
        <p className="text-sm text-purple-300">
          <span className="font-semibold">🎮 Game Drivers:</span> Java Runtime, Visual C++ Redistributable, 
          .NET Framework ve XNA gibi oyunlar ve uygulamalar için gerekli runtime güncellemeleri.
        </p>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">
            {updates.length > 0
              ? `${updates.length} Runtime Güncellemesi`
              : 'Runtime Güncellemesi Yok'}
          </h3>
        </div>

        <button onClick={onCheckUpdates} className="btn btn-primary">
          🔍 Runtime'ları Tara
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
          <p className="text-sm text-red-300">
            <span className="font-semibold">❌ Hata:</span> {error}
          </p>
        </div>
      )}

      {/* Updates list */}
      {updates.length === 0 ? (
        <div className="text-center py-16">
          <div className="text-6xl mb-4">✅</div>
          <h3 className="text-xl font-semibold text-white mb-2">
            Tüm Runtime'lar Güncel
          </h3>
          <p className="text-gray-400">
            Java, Visual C++, .NET ve XNA güncellemesi bulunamadı.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {updates.map((update) => (
            <RuntimeUpdateCard
              key={update.id}
              update={update}
              isInstalling={installingId === update.id}
              onInstall={() => onInstall(update)}
              formatSize={formatSize}
            />
          ))}
        </div>
      )}

      {/* Install all button */}
      {updates.length > 1 && (
        <div className="flex justify-center pt-4">
          <button className="btn btn-primary text-lg px-8 py-3">
            🎮 Tümünü Güncelle ({updates.length})
          </button>
        </div>
      )}
    </div>
  );
}

interface RuntimeUpdateCardProps {
  update: RuntimeUpdate;
  isInstalling: boolean;
  onInstall: () => void;
  formatSize: (bytes: number) => string;
}

function RuntimeUpdateCard({
  update,
  isInstalling,
  onInstall,
  formatSize,
}: RuntimeUpdateCardProps) {
  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'java': return 'bg-orange-600/20';
      case 'dotnet': return 'bg-purple-600/20';
      case 'vcredist': return 'bg-blue-600/20';
      case 'xna': return 'bg-green-600/20';
      default: return 'bg-gray-600/20';
    }
  };

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case 'java': return { color: 'bg-orange-500/20 text-orange-400', label: 'Java' };
      case 'dotnet': return { color: 'bg-purple-500/20 text-purple-400', label: '.NET' };
      case 'vcredist': return { color: 'bg-blue-500/20 text-blue-400', label: 'VC++' };
      case 'xna': return { color: 'bg-green-500/20 text-green-400', label: 'XNA' };
      default: return { color: 'bg-gray-500/20 text-gray-400', label: 'Other' };
    }
  };

  const badge = getCategoryBadge(update.category);

  return (
    <div className="glass rounded-lg p-6 card-hover">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 ${getCategoryColor(update.category)} rounded-lg flex items-center justify-center text-2xl`}>
              {update.icon}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-white">{update.name}</h4>
                <span className={`px-2 py-0.5 text-xs rounded ${badge.color}`}>
                  {badge.label}
                </span>
              </div>
              <p className="text-sm text-gray-400">{update.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 mt-4">
            <div className="flex items-center gap-2">
              <span className="text-gray-500 text-sm">Mevcut:</span>
              <span className="px-2 py-1 bg-gray-700 rounded text-sm font-mono">
                v{update.currentVersion}
              </span>
            </div>
            <span className="text-gray-500">→</span>
            <div className="flex items-center gap-2">
              <span className="text-gray-500 text-sm">Yeni:</span>
              <span className="px-2 py-1 bg-purple-500/20 text-purple-400 rounded text-sm font-mono">
                v{update.availableVersion}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 mt-3 text-sm text-gray-400">
            <span>📅 {update.releaseDate}</span>
            <span>📦 {formatSize(update.fileSize)}</span>
            {update.is64Bit ? (
              <span className="text-xs bg-gray-700 px-2 py-0.5 rounded">64-bit</span>
            ) : (
              <span className="text-xs bg-gray-700 px-2 py-0.5 rounded">32-bit</span>
            )}
          </div>
        </div>

        <div className="ml-4">
          {isInstalling ? (
            <div className="w-32">
              <div className="spinner mx-auto"></div>
              <p className="text-xs text-gray-400 text-center mt-2">İndiriliyor...</p>
            </div>
          ) : (
            <button onClick={onInstall} className="btn btn-primary whitespace-nowrap">
              ⬇️ Güncelle
            </button>
          )}
        </div>
      </div>
    </div>
  );
}