import React, { useState } from 'react';
import type { Driver } from '../../shared/types';

interface DriverCardProps {
  driver: Driver;
  showUpdateButton?: boolean;
  onCheckUpdate?: () => void;
}

export function DriverCard({ driver, showUpdateButton, onCheckUpdate }: DriverCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const getCategoryIcon = (category: string): string => {
    const icons: Record<string, string> = {
      gpu: '🎮',
      cpu: '💻',
      audio: '🔊',
      network: '🌐',
      usb: '🔌',
      storage: '💾',
      chipset: '🔧',
      other: '📦',
    };
    return icons[category] || '📦';
  };

  const formatDate = (dateStr: string): string => {
    if (!dateStr) return 'Bilinmiyor';
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('tr-TR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="glass rounded-lg p-4 card-hover">
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-4">
          {/* Icon */}
          <div className="w-12 h-12 bg-dark-100 rounded-lg flex items-center justify-center text-2xl">
            {getCategoryIcon(driver.deviceClass)}
          </div>

          {/* Info */}
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h4 className="font-semibold text-white">{driver.deviceName}</h4>
              {driver.isSigned ? (
                <span className="badge badge-success">✓ İmzalı</span>
              ) : (
                <span className="badge badge-warning">⚠ İmzasız</span>
              )}
            </div>
            
            <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
              <span>{driver.manufacturer}</span>
              <span>•</span>
              <span>v{driver.version}</span>
              <span>•</span>
              <span>{formatDate(driver.date)}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {showUpdateButton && (
            <button
              onClick={onCheckUpdate}
              className="btn btn-ghost text-sm"
            >
              Güncelleme Kontrol
            </button>
          )}
          
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="btn btn-ghost p-2"
          >
            {isExpanded ? '▲' : '▼'}
          </button>
        </div>
      </div>

      {/* Expanded details */}
      {isExpanded && (
        <div className="mt-4 pt-4 border-t border-gray-700/50 slide-in">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-500">Hardware ID:</span>
              <p className="text-gray-300 font-mono text-xs mt-1 break-all">
                {driver.hardwareId}
              </p>
            </div>
            <div>
              <span className="text-gray-500">INF Dosyası:</span>
              <p className="text-gray-300 mt-1">{driver.infName || 'Bilinmiyor'}</p>
            </div>
            <div>
              <span className="text-gray-500">Kategori:</span>
              <p className="text-gray-300 mt-1 capitalize">{driver.deviceClass}</p>
            </div>
            <div>
              <span className="text-gray-500">Durum:</span>
              <p className="text-gray-300 mt-1">
                {driver.isSigned ? 'Microsoft İmzalı' : 'İmzasız Driver'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
