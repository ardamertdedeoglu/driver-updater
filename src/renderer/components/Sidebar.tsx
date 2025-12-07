import React from 'react';
import type { Tab } from '../../shared/types';

interface SidebarProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  updateCount: number;
}

export function Sidebar({ activeTab, onTabChange, updateCount }: SidebarProps) {
  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'drivers', label: 'Sürücüler', icon: '💻' },
    { id: 'updates', label: 'Güncellemeler', icon: '🔄' },
    { id: 'backup', label: 'Yedekleme', icon: '💾' },
    { id: 'settings', label: 'Ayarlar', icon: '⚙️' },
  ];

  return (
    <aside className="w-64 bg-dark-200 border-r border-gray-700/50 flex flex-col">
      {/* Logo */}
      <div className="p-6 border-b border-gray-700/50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center text-xl">
            🔧
          </div>
          <div>
            <h1 className="font-bold text-lg text-white">Driver Updater</h1>
            <p className="text-xs text-gray-400">Windows Sürücü Yönetimi</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4">
        <ul className="space-y-2">
          {tabs.map((tab) => (
            <li key={tab.id}>
              <button
                onClick={() => onTabChange(tab.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 ${
                  activeTab === tab.id
                    ? 'bg-primary-600 text-white'
                    : 'text-gray-400 hover:bg-dark-100 hover:text-white'
                }`}
              >
                <span className="text-lg">{tab.icon}</span>
                <span className="font-medium">{tab.label}</span>
                
                {/* Update badge */}
                {tab.id === 'updates' && updateCount > 0 && (
                  <span className="ml-auto bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">
                    {updateCount}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-gray-700/50">
        <div className="text-xs text-gray-500 text-center">
          <p>Güvenli Sürücü Güncelleme</p>
          <p className="mt-1">v1.0.0</p>
        </div>
      </div>
    </aside>
  );
}
