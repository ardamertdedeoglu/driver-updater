import React, { useState, useEffect } from 'react';
import type { BackupInfo, RestorePoint } from '../../shared/types';

export function BackupPage() {
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [restorePoints, setRestorePoints] = useState<RestorePoint[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    loadBackups();
    loadRestorePoints();
  }, []);

  const loadBackups = async () => {
    setIsLoading(true);
    try {
      if (window.electronAPI) {
        const backupList = await window.electronAPI.listBackups();
        setBackups(backupList);
      }
    } catch (error) {
      console.error('Failed to load backups:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadRestorePoints = async () => {
    try {
      if (window.electronAPI) {
        const points = await window.electronAPI.getRestorePoints();
        setRestorePoints(points);
      }
    } catch (error) {
      console.error('Failed to load restore points:', error);
    }
  };

  const handleCreateBackup = async () => {
    setIsCreatingBackup(true);
    setMessage(null);

    try {
      if (window.electronAPI) {
        const result = await window.electronAPI.createBackup();
        setMessage({ type: 'success', text: 'Yedekleme başarıyla oluşturuldu!' });
        await loadBackups();
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Yedekleme oluşturulamadı.' });
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const handleRestore = async (backupId: string) => {
    if (!confirm('Bu yedeği geri yüklemek istediğinizden emin misiniz?')) {
      return;
    }

    setIsLoading(true);
    setMessage(null);

    try {
      if (window.electronAPI) {
        await window.electronAPI.restoreBackup(backupId);
        setMessage({ type: 'success', text: 'Yedek başarıyla geri yüklendi!' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Yedek geri yüklenemedi.' });
    } finally {
      setIsLoading(false);
    }
  };

  const formatSize = (bytes: number): string => {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const formatDate = (dateStr: string): string => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleString('tr-TR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-8">
      {/* Message */}
      {message && (
        <div
          className={`p-4 rounded-lg ${
            message.type === 'success'
              ? 'bg-green-500/20 border border-green-500/50 text-green-400'
              : 'bg-red-500/20 border border-red-500/50 text-red-400'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Create backup section */}
      <section className="glass rounded-lg p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-white">Sürücü Yedekleme</h3>
            <p className="text-sm text-gray-400 mt-1">
              Tüm 3. parti sürücülerinizi yedekleyin
            </p>
          </div>
          
          <button
            onClick={handleCreateBackup}
            disabled={isCreatingBackup}
            className="btn btn-primary flex items-center gap-2"
          >
            {isCreatingBackup ? (
              <>
                <span className="spinner w-4 h-4"></span>
                Yedekleniyor...
              </>
            ) : (
              <>💾 Yedek Oluştur</>
            )}
          </button>
        </div>
      </section>

      {/* Backups list */}
      <section>
        <h3 className="text-lg font-semibold text-white mb-4">
          Mevcut Yedekler
          <span className="text-sm font-normal text-gray-500 ml-2">
            ({backups.length})
          </span>
        </h3>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="spinner"></div>
          </div>
        ) : backups.length === 0 ? (
          <div className="text-center py-12 glass rounded-lg">
            <div className="text-4xl mb-4">📂</div>
            <p className="text-gray-400">Henüz yedek oluşturulmamış</p>
          </div>
        ) : (
          <div className="space-y-3">
            {backups.map((backup) => (
              <div
                key={backup.id}
                className="glass rounded-lg p-4 flex items-center justify-between card-hover"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-primary-600/20 rounded-lg flex items-center justify-center text-2xl">
                    💾
                  </div>
                  <div>
                    <h4 className="font-medium text-white">{backup.id}</h4>
                    <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
                      <span>📅 {formatDate(backup.createdAt)}</span>
                      <span>📊 {backup.driverCount} sürücü</span>
                      <span>📦 {formatSize(backup.size)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleRestore(backup.id)}
                    className="btn btn-secondary text-sm"
                  >
                    ↩️ Geri Yükle
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* System restore points */}
      <section>
        <h3 className="text-lg font-semibold text-white mb-4">
          Sistem Geri Yükleme Noktaları
          <span className="text-sm font-normal text-gray-500 ml-2">
            ({restorePoints.length})
          </span>
        </h3>

        {restorePoints.length === 0 ? (
          <div className="text-center py-8 glass rounded-lg">
            <p className="text-gray-400">Geri yükleme noktası bulunamadı</p>
          </div>
        ) : (
          <div className="space-y-2">
            {restorePoints.slice(0, 5).map((point) => (
              <div
                key={point.sequenceNumber}
                className="glass rounded-lg p-3 flex items-center gap-4"
              >
                <span className="text-lg">📍</span>
                <div className="flex-1">
                  <p className="text-sm text-white">{point.description}</p>
                  <p className="text-xs text-gray-400">{point.creationTime}</p>
                </div>
                <span className="text-xs text-gray-500">#{point.sequenceNumber}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
