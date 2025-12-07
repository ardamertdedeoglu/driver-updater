import React, { useState } from 'react';
import type { Settings } from '../../shared/types';

const DEFAULT_SETTINGS: Settings = {
  autoCheckUpdates: true,
  checkInterval: 'weekly',
  createRestorePoint: true,
  backupBeforeInstall: true,
  onlyWhqlDrivers: true,
};

export function SettingsPage() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);

  const handleChange = (key: keyof Settings, value: any) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const handleSave = () => {
    // Save to localStorage or electron store
    localStorage.setItem('driver-updater-settings', JSON.stringify(settings));
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="max-w-2xl space-y-8">
      {/* Auto update settings */}
      <section className="glass rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">Otomatik Güncelleme</h3>
        
        <div className="space-y-4">
          <ToggleSetting
            label="Otomatik güncelleme kontrolü"
            description="Belirlenen aralıklarla güncellemeleri otomatik kontrol et"
            checked={settings.autoCheckUpdates}
            onChange={(checked) => handleChange('autoCheckUpdates', checked)}
          />

          {settings.autoCheckUpdates && (
            <div className="ml-8">
              <label className="text-sm text-gray-400">Kontrol sıklığı</label>
              <select
                value={settings.checkInterval}
                onChange={(e) => handleChange('checkInterval', e.target.value)}
                className="mt-1 w-full px-3 py-2 bg-dark-100 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-primary-500"
              >
                <option value="daily">Günlük</option>
                <option value="weekly">Haftalık</option>
                <option value="monthly">Aylık</option>
              </select>
            </div>
          )}
        </div>
      </section>

      {/* Security settings */}
      <section className="glass rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">Güvenlik</h3>
        
        <div className="space-y-4">
          <ToggleSetting
            label="Geri yükleme noktası oluştur"
            description="Her güncelleme öncesi otomatik geri yükleme noktası oluştur"
            checked={settings.createRestorePoint}
            onChange={(checked) => handleChange('createRestorePoint', checked)}
          />

          <ToggleSetting
            label="Yükleme öncesi yedekleme"
            description="Güncelleme öncesi mevcut sürücüyü yedekle"
            checked={settings.backupBeforeInstall}
            onChange={(checked) => handleChange('backupBeforeInstall', checked)}
          />

          <ToggleSetting
            label="Sadece WHQL sertifikalı sürücüler"
            description="Yalnızca Microsoft onaylı sürücüleri göster"
            checked={settings.onlyWhqlDrivers}
            onChange={(checked) => handleChange('onlyWhqlDrivers', checked)}
          />
        </div>
      </section>

      {/* About section */}
      <section className="glass rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">Hakkında</h3>
        
        <div className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-400">Uygulama</span>
            <span className="text-white">Driver Updater</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Sürüm</span>
            <span className="text-white">1.0.0</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Platform</span>
            <span className="text-white">Windows</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Framework</span>
            <span className="text-white">Electron + React</span>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-gray-700/50">
          <p className="text-xs text-gray-500 text-center">
            ⚠️ Driver güncellemeleri sistem kararlılığını etkileyebilir.
            <br />
            Her zaman güncelleme öncesi yedek almayı unutmayın.
          </p>
        </div>
      </section>

      {/* Save button */}
      <div className="flex justify-end">
        <button onClick={handleSave} className="btn btn-primary">
          {saved ? '✓ Kaydedildi' : 'Ayarları Kaydet'}
        </button>
      </div>
    </div>
  );
}

interface ToggleSettingProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleSetting({ label, description, checked, onChange }: ToggleSettingProps) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-white">{label}</p>
        <p className="text-sm text-gray-400">{description}</p>
      </div>
      
      <button
        onClick={() => onChange(!checked)}
        className={`relative w-12 h-6 rounded-full transition-colors duration-200 ${
          checked ? 'bg-primary-600' : 'bg-gray-600'
        }`}
      >
        <span
          className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform duration-200 ${
            checked ? 'translate-x-6' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
