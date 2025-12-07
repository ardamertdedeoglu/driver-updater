import React from 'react';

interface HeaderProps {
  title: string;
  onRefresh?: () => void;
  isLoading?: boolean;
}

export function Header({ title, onRefresh, isLoading }: HeaderProps) {
  return (
    <header className="h-16 bg-dark-200 border-b border-gray-700/50 flex items-center justify-between px-6">
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      
      <div className="flex items-center gap-4">
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="btn btn-secondary flex items-center gap-2"
          >
            <span className={isLoading ? 'animate-spin' : ''}>🔄</span>
            {isLoading ? 'Yükleniyor...' : 'Yenile'}
          </button>
        )}

        {/* System status indicators */}
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 bg-green-500 rounded-full" title="Sistem Çalışıyor"></span>
          <span className="text-sm text-gray-400">Hazır</span>
        </div>
      </div>
    </header>
  );
}
