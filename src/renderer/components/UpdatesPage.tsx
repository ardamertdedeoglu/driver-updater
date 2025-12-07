import React, { useState } from 'react';
import type { DriverUpdate, InstallationProgress } from '../../shared/types';
import { ProgressBar } from './ProgressBar';

interface UpdatesPageProps {
  updates: DriverUpdate[];
  isLoading: boolean;
  installProgress: InstallationProgress | null;
  onCheckUpdates: () => void;
  isAdmin?: boolean;
}

export function UpdatesPage({
  updates,
  isLoading,
  installProgress,
  onCheckUpdates,
  isAdmin = true,
}: UpdatesPageProps) {
  const [installingId, setInstallingId] = useState<string | null>(null);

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

  const formatSize = (bytes: number): string => {
    if (!bytes) return 'Bilinmiyor';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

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
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">
            {updates.length > 0
              ? `${updates.length} Güncelleme Mevcut`
              : 'Tüm Sürücüler Güncel'}
          </h3>
          <p className="text-sm text-gray-400 mt-1">
            Yüklü sürücüleriniz için mevcut güncellemeler
          </p>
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
            Tüm Sürücüler Güncel!
          </h3>
          <p className="text-gray-400">
            Sisteminizde güncellenmesi gereken sürücü bulunamadı.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {updates.map((update) => (
            <UpdateCard
              key={update.currentDriver.id}
              update={update}
              isInstalling={installingId === update.currentDriver.id}
              installProgress={
                installingId === update.currentDriver.id ? installProgress : null
              }
              onInstall={() => handleInstall(update)}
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

interface UpdateCardProps {
  update: DriverUpdate;
  isInstalling: boolean;
  installProgress: InstallationProgress | null;
  onInstall: () => void;
  formatSize: (bytes: number) => string;
  isAdmin?: boolean;
}

function UpdateCard({
  update,
  isInstalling,
  installProgress,
  onInstall,
  formatSize,
  isAdmin = true,
}: UpdateCardProps) {
  const { currentDriver, availableVersion, releaseDate, fileSize, isWhqlCertified } = update;

  return (
    <div className="glass rounded-lg p-6 card-hover">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          {/* Device info */}
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-primary-600/20 rounded-lg flex items-center justify-center text-2xl">
              🔄
            </div>
            <div>
              <h4 className="font-semibold text-white">{currentDriver.deviceName}</h4>
              <p className="text-sm text-gray-400">{currentDriver.manufacturer}</p>
            </div>
          </div>

          {/* Version comparison */}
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

          {/* Meta info */}
          <div className="flex items-center gap-4 mt-3 text-sm text-gray-400">
            <span>📅 {releaseDate}</span>
            <span>📦 {formatSize(fileSize)}</span>
            {isWhqlCertified && (
              <span className="badge badge-success">✓ WHQL</span>
            )}
          </div>
        </div>

        {/* Install button */}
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

      {/* Progress bar during installation */}
      {isInstalling && installProgress && (
        <div className="mt-4 pt-4 border-t border-gray-700/50">
          <ProgressBar progress={installProgress} />
        </div>
      )}
    </div>
  );
}
