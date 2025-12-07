import React from 'react';

interface AdminWarningProps {
  onRestartAsAdmin: () => void;
}

export function AdminWarning({ onRestartAsAdmin }: AdminWarningProps) {
  return (
    <div className="mb-6 p-4 bg-yellow-500/20 border border-yellow-500/50 rounded-lg flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className="text-2xl">⚠️</span>
        <div>
          <h3 className="font-medium text-yellow-400">Yönetici Yetkileri Gerekli</h3>
          <p className="text-sm text-yellow-300/70">
            Sürücü güncellemelerini yüklemek için yönetici olarak çalıştırmanız gerekiyor.
          </p>
        </div>
      </div>
      
      <button
        onClick={onRestartAsAdmin}
        className="btn bg-yellow-600 hover:bg-yellow-700 text-white"
      >
        Yönetici Olarak Başlat
      </button>
    </div>
  );
}
