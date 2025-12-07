import React, { useState } from 'react';
import type { Driver, DriverCategory } from '../../shared/types';
import { DriverCard } from './DriverCard';

interface DriversPageProps {
  drivers: Driver[];
  isLoading: boolean;
  onRefresh: () => void;
}

const CATEGORY_LABELS: Record<DriverCategory, string> = {
  gpu: '🎮 Ekran Kartı',
  cpu: '💻 İşlemci',
  audio: '🔊 Ses',
  network: '🌐 Ağ',
  usb: '🔌 USB',
  storage: '💾 Depolama',
  chipset: '🔧 Yonga Seti',
  other: '📦 Diğer',
};

const CATEGORY_ORDER: DriverCategory[] = [
  'gpu', 'cpu', 'audio', 'network', 'storage', 'usb', 'chipset', 'other'
];

export function DriversPage({ drivers, isLoading, onRefresh }: DriversPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<DriverCategory | 'all'>('all');

  // Filter drivers
  const filteredDrivers = drivers.filter((driver) => {
    const matchesSearch = 
      driver.deviceName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      driver.manufacturer.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesCategory = 
      selectedCategory === 'all' || driver.deviceClass === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  // Group drivers by category
  const groupedDrivers = CATEGORY_ORDER.reduce((acc, category) => {
    const categoryDrivers = filteredDrivers.filter(d => d.deviceClass === category);
    if (categoryDrivers.length > 0) {
      acc[category] = categoryDrivers;
    }
    return acc;
  }, {} as Record<DriverCategory, Driver[]>);

  // Get category counts
  const categoryCounts = drivers.reduce((acc, driver) => {
    acc[driver.deviceClass] = (acc[driver.deviceClass] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="spinner mx-auto mb-4"></div>
          <p className="text-gray-400">Sürücüler taranıyor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search and filters */}
      <div className="flex gap-4">
        <div className="flex-1 relative">
          <input
            type="text"
            placeholder="Sürücü ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-4 py-2 pl-10 bg-dark-200 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary-500"
          />
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
            🔍
          </span>
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value as DriverCategory | 'all')}
          className="px-4 py-2 bg-dark-200 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-primary-500"
        >
          <option value="all">Tüm Kategoriler ({drivers.length})</option>
          {CATEGORY_ORDER.map((category) => (
            categoryCounts[category] > 0 && (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]} ({categoryCounts[category]})
              </option>
            )
          ))}
        </select>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard
          icon="📊"
          label="Toplam Sürücü"
          value={drivers.length}
          color="blue"
        />
        <StatCard
          icon="✅"
          label="İmzalı"
          value={drivers.filter(d => d.isSigned).length}
          color="green"
        />
        <StatCard
          icon="⚠️"
          label="İmzasız"
          value={drivers.filter(d => !d.isSigned).length}
          color="yellow"
        />
        <StatCard
          icon="🎮"
          label="GPU"
          value={categoryCounts['gpu'] || 0}
          color="purple"
        />
      </div>

      {/* Driver list by category */}
      {Object.keys(groupedDrivers).length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <p className="text-4xl mb-4">🔍</p>
          <p>Eşleşen sürücü bulunamadı</p>
        </div>
      ) : (
        <div className="space-y-8">
          {(Object.entries(groupedDrivers) as [DriverCategory, Driver[]][]).map(
            ([category, categoryDrivers]) => (
              <div key={category}>
                <h3 className="text-lg font-semibold text-gray-300 mb-4">
                  {CATEGORY_LABELS[category]}
                  <span className="text-sm font-normal text-gray-500 ml-2">
                    ({categoryDrivers.length})
                  </span>
                </h3>
                <div className="grid gap-4">
                  {categoryDrivers.map((driver, index) => (
                    <DriverCard key={`${driver.hardwareId}-${index}`} driver={driver} />
                  ))}
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

interface StatCardProps {
  icon: string;
  label: string;
  value: number;
  color: 'blue' | 'green' | 'yellow' | 'purple';
}

function StatCard({ icon, label, value, color }: StatCardProps) {
  const colorClasses = {
    blue: 'bg-blue-500/20 border-blue-500/30 text-blue-400',
    green: 'bg-green-500/20 border-green-500/30 text-green-400',
    yellow: 'bg-yellow-500/20 border-yellow-500/30 text-yellow-400',
    purple: 'bg-purple-500/20 border-purple-500/30 text-purple-400',
  };

  return (
    <div className={`p-4 rounded-lg border ${colorClasses[color]}`}>
      <div className="flex items-center gap-3">
        <span className="text-2xl">{icon}</span>
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-sm opacity-80">{label}</p>
        </div>
      </div>
    </div>
  );
}
