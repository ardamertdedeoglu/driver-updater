import React, { useState, useEffect } from 'react';
import type { Driver, DriverCategory, DriverStoreEntry } from '../../shared/types';
import { DriverCard } from './DriverCard';

interface DriversPageProps {
  drivers: Driver[];
  isLoading: boolean;
  onRefresh: () => void;
  isAdmin: boolean;
}

type TabType = 'active' | 'store';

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

export function DriversPage({ drivers, isLoading, onRefresh, isAdmin }: DriversPageProps) {
  const [activeTab, setActiveTab] = useState<TabType>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<DriverCategory | 'all'>('all');
  
  // Driver Store state
  const [storeDrivers, setStoreDrivers] = useState<DriverStoreEntry[]>([]);
  const [storeLoading, setStoreLoading] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [storeFilter, setStoreFilter] = useState<'all' | 'inbox' | 'thirdparty'>('all');

  // Load Driver Store when switching to that tab
  useEffect(() => {
    if (activeTab === 'store' && storeDrivers.length === 0 && !storeLoading && isAdmin) {
      loadDriverStore();
    }
  }, [activeTab, isAdmin]);

  const loadDriverStore = async () => {
    setStoreLoading(true);
    setStoreError(null);
    try {
      const entries = await window.electronAPI.scanDriverStore();
      setStoreDrivers(entries);
    } catch (error) {
      console.error('Error loading driver store:', error);
      setStoreError(error instanceof Error ? error.message : 'Driver Store yüklenemedi');
    } finally {
      setStoreLoading(false);
    }
  };

  // Filter active drivers
  const filteredDrivers = drivers.filter((driver) => {
    const matchesSearch = 
      driver.deviceName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      driver.manufacturer.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesCategory = 
      selectedCategory === 'all' || driver.deviceClass === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  // Filter store drivers
  const filteredStoreDrivers = storeDrivers.filter((entry) => {
    const matchesSearch = 
      entry.infName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.provider.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.className.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesFilter = 
      storeFilter === 'all' || 
      (storeFilter === 'inbox' && entry.isInbox) ||
      (storeFilter === 'thirdparty' && !entry.isInbox);

    return matchesSearch && matchesFilter;
  });

  // Group active drivers by category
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

  // Group store drivers by provider
  const groupedStoreDrivers = filteredStoreDrivers.reduce((acc, entry) => {
    const provider = entry.provider || 'Bilinmeyen';
    if (!acc[provider]) {
      acc[provider] = [];
    }
    acc[provider].push(entry);
    return acc;
  }, {} as Record<string, DriverStoreEntry[]>);

  // Store statistics
  const storeStats = {
    total: storeDrivers.length,
    inbox: storeDrivers.filter(e => e.isInbox).length,
    thirdParty: storeDrivers.filter(e => !e.isInbox).length,
  };

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="flex border-b border-gray-700">
        <button
          onClick={() => setActiveTab('active')}
          className={`px-6 py-3 font-medium transition-colors relative ${
            activeTab === 'active'
              ? 'text-primary-400'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <span>⚡</span>
            Aktif Sürücüler
            <span className="px-2 py-0.5 text-xs bg-dark-300 rounded-full">
              {drivers.length}
            </span>
          </span>
          {activeTab === 'active' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-500" />
          )}
        </button>
        
        <button
          onClick={() => setActiveTab('store')}
          className={`px-6 py-3 font-medium transition-colors relative ${
            activeTab === 'store'
              ? 'text-primary-400'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <span>📦</span>
            Driver Store
            {storeDrivers.length > 0 && (
              <span className="px-2 py-0.5 text-xs bg-dark-300 rounded-full">
                {storeDrivers.length}
              </span>
            )}
          </span>
          {activeTab === 'store' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-500" />
          )}
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'active' ? (
        <ActiveDriversTab
          drivers={filteredDrivers}
          groupedDrivers={groupedDrivers}
          categoryCounts={categoryCounts}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          allDriversCount={drivers.length}
          isLoading={isLoading}
        />
      ) : (
        <DriverStoreTab
          storeDrivers={filteredStoreDrivers}
          groupedStoreDrivers={groupedStoreDrivers}
          storeStats={storeStats}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          storeFilter={storeFilter}
          setStoreFilter={setStoreFilter}
          isLoading={storeLoading}
          error={storeError}
          isAdmin={isAdmin}
          onRefresh={loadDriverStore}
        />
      )}
    </div>
  );
}

// ==================== Active Drivers Tab ====================

interface ActiveDriversTabProps {
  drivers: Driver[];
  groupedDrivers: Record<DriverCategory, Driver[]>;
  categoryCounts: Record<string, number>;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedCategory: DriverCategory | 'all';
  setSelectedCategory: (category: DriverCategory | 'all') => void;
  allDriversCount: number;
  isLoading: boolean;
}

function ActiveDriversTab({
  drivers,
  groupedDrivers,
  categoryCounts,
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  allDriversCount,
  isLoading,
}: ActiveDriversTabProps) {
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
      {/* Info box */}
      <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
        <p className="text-sm text-blue-300">
          <span className="font-semibold">💡 Aktif Sürücüler:</span> Şu an sisteminizde bir cihaza bağlı olarak kullanılan sürücüler.
          Sadece bu sürücüler için güncellemeler kontrol edilir.
        </p>
      </div>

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
          <option value="all">Tüm Kategoriler ({allDriversCount})</option>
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
        <StatCard icon="📊" label="Toplam Sürücü" value={allDriversCount} color="blue" />
        <StatCard icon="✅" label="İmzalı" value={drivers.filter(d => d.isSigned).length} color="green" />
        <StatCard icon="⚠️" label="İmzasız" value={drivers.filter(d => !d.isSigned).length} color="yellow" />
        <StatCard icon="🎮" label="GPU" value={categoryCounts['gpu'] || 0} color="purple" />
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

// ==================== Driver Store Tab ====================

interface DriverStoreTabProps {
  storeDrivers: DriverStoreEntry[];
  groupedStoreDrivers: Record<string, DriverStoreEntry[]>;
  storeStats: { total: number; inbox: number; thirdParty: number };
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  storeFilter: 'all' | 'inbox' | 'thirdparty';
  setStoreFilter: (filter: 'all' | 'inbox' | 'thirdparty') => void;
  isLoading: boolean;
  error: string | null;
  isAdmin: boolean;
  onRefresh: () => void;
}

function DriverStoreTab({
  storeDrivers,
  groupedStoreDrivers,
  storeStats,
  searchQuery,
  setSearchQuery,
  storeFilter,
  setStoreFilter,
  isLoading,
  error,
  isAdmin,
  onRefresh,
}: DriverStoreTabProps) {
  if (!isAdmin) {
    return (
      <div className="text-center py-12">
        <p className="text-6xl mb-4">🔒</p>
        <h3 className="text-xl font-semibold text-gray-200 mb-2">Yönetici Yetkileri Gerekli</h3>
        <p className="text-gray-400 mb-4">
          Driver Store'u görüntülemek için uygulamayı yönetici olarak çalıştırmanız gerekiyor.
        </p>
        <button
          onClick={() => window.electronAPI.restartAsAdmin()}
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
          <p className="text-gray-400">Driver Store taranıyor (DISM)...</p>
          <p className="text-gray-500 text-sm mt-2">Bu işlem biraz zaman alabilir</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-6xl mb-4">❌</p>
        <h3 className="text-xl font-semibold text-red-400 mb-2">Hata Oluştu</h3>
        <p className="text-gray-400 mb-4">{error}</p>
        <button
          onClick={onRefresh}
          className="px-4 py-2 bg-dark-200 text-white rounded-lg hover:bg-dark-300 transition-colors"
        >
          Tekrar Dene
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Info box */}
      <div className="p-4 bg-purple-500/10 border border-purple-500/30 rounded-lg">
        <p className="text-sm text-purple-300">
          <span className="font-semibold">📦 Driver Store:</span> Windows Driver Store'daki tüm INF dosyaları.
          Eski sürücü versiyonları, yedekler ve hiç kullanılmayan sürücüler dahil.
          "Inbox" sürücüler Windows ile birlikte gelen sürücülerdir.
        </p>
      </div>

      {/* Search and filters */}
      <div className="flex gap-4">
        <div className="flex-1 relative">
          <input
            type="text"
            placeholder="INF adı, sağlayıcı veya sınıf ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-4 py-2 pl-10 bg-dark-200 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary-500"
          />
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
            🔍
          </span>
        </div>

        <select
          value={storeFilter}
          onChange={(e) => setStoreFilter(e.target.value as 'all' | 'inbox' | 'thirdparty')}
          className="px-4 py-2 bg-dark-200 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-primary-500"
        >
          <option value="all">Tümü ({storeStats.total})</option>
          <option value="thirdparty">3. Parti ({storeStats.thirdParty})</option>
          <option value="inbox">Windows Inbox ({storeStats.inbox})</option>
        </select>

        <button
          onClick={onRefresh}
          className="px-4 py-2 bg-dark-200 border border-gray-700 rounded-lg text-white hover:bg-dark-300 transition-colors"
        >
          🔄 Yenile
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard icon="📦" label="Toplam INF" value={storeStats.total} color="purple" />
        <StatCard icon="🏭" label="3. Parti" value={storeStats.thirdParty} color="blue" />
        <StatCard icon="🪟" label="Windows Inbox" value={storeStats.inbox} color="green" />
      </div>

      {/* Driver Store list by provider */}
      {Object.keys(groupedStoreDrivers).length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <p className="text-4xl mb-4">🔍</p>
          <p>Eşleşen sürücü bulunamadı</p>
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(groupedStoreDrivers)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([provider, entries]) => (
              <div key={provider} className="bg-dark-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-dark-300 border-b border-gray-700">
                  <h3 className="font-semibold text-gray-200">
                    {provider}
                    <span className="text-sm font-normal text-gray-500 ml-2">
                      ({entries.length} sürücü)
                    </span>
                  </h3>
                </div>
                <div className="divide-y divide-gray-700">
                  {entries.map((entry) => (
                    <DriverStoreEntryCard key={entry.id} entry={entry} />
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

// ==================== Components ====================

interface DriverStoreEntryCardProps {
  entry: DriverStoreEntry;
}

function DriverStoreEntryCard({ entry }: DriverStoreEntryCardProps) {
  return (
    <div className="px-4 py-3 hover:bg-dark-300/50 transition-colors">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-2xl">{entry.isInbox ? '🪟' : '📄'}</span>
          <div>
            <p className="font-medium text-gray-200">{entry.infName}</p>
            <p className="text-sm text-gray-400">
              {entry.className} • {entry.version || 'Sürüm bilinmiyor'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {entry.date && (
            <span className="text-sm text-gray-500">{entry.date}</span>
          )}
          {entry.isInbox ? (
            <span className="px-2 py-1 text-xs bg-green-500/20 text-green-400 rounded">
              Inbox
            </span>
          ) : (
            <span className="px-2 py-1 text-xs bg-blue-500/20 text-blue-400 rounded">
              3. Parti
            </span>
          )}
        </div>
      </div>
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
