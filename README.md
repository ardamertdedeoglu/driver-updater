# Driver Updater

Windows sistemlerinde donanım sürücülerini görüntüleyen, güncellemeleri denetleyen ve güvenli şekilde yükleyen bir Electron masaüstü uygulaması.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-Windows-lightgrey.svg)
![Electron](https://img.shields.io/badge/Electron-28.0.0-47848F.svg)

## ✨ Özellikler

- **🔍 Sürücü Tarama**: WMI kullanarak sistemdeki tüm sürücüleri listeler
- **🔄 Güncelleme Kontrolü**: NVIDIA, AMD ve Intel sürücüleri için güncelleme tarar
- **⬇️ Güvenli İndirme**: SHA256 hash ve Authenticode imza doğrulaması
- **💾 Otomatik Yedekleme**: Güncelleme öncesi DISM ile sürücü yedekleme
- **📍 Geri Yükleme Noktası**: Windows System Restore entegrasyonu
- **↩️ Otomatik Rollback**: Başarısız güncellemelerde otomatik geri alma

## 🛡️ Güvenlik Önlemleri

1. **Hash Doğrulama**: İndirilen dosyaların SHA256 hash kontrolü
2. **İmza Doğrulama**: Windows Authenticode imza kontrolü
3. **HTTPS Zorunluluğu**: Tüm indirmeler HTTPS üzerinden
4. **Admin Yetkileri**: UAC entegrasyonu ile güvenli yetki yükseltme
5. **Restore Point**: Her güncellemeden önce geri yükleme noktası
6. **Driver Backup**: DISM ile mevcut sürücülerin yedeklenmesi

## 🚀 Kurulum

### Gereksinimler

- Node.js 18+
- Windows 10/11 (64-bit)
- Yönetici yetkileri (sürücü yüklemesi için)

### Geliştirme Ortamı

```bash
# Bağımlılıkları yükle
npm install

# Geliştirme modunda çalıştır
npm run dev

# Uygulamayı derle
npm run build

# Dağıtılabilir paket oluştur
npm run dist
```

## 📁 Proje Yapısı

```
driver-updater/
├── src/
│   ├── main/                    # Electron Main Process
│   │   ├── index.ts             # Ana giriş noktası
│   │   ├── preload.ts           # Context bridge
│   │   ├── ipc-handlers.ts      # IPC handler'ları
│   │   └── services/
│   │       ├── driver-scanner.ts    # WMI sürücü tarama
│   │       ├── security-service.ts  # Hash/imza doğrulama
│   │       ├── backup-service.ts    # Yedekleme/geri yükleme
│   │       ├── installer-service.ts # Güvenli yükleme
│   │       └── update-checker.ts    # Güncelleme kontrolü
│   ├── renderer/                # React UI
│   │   ├── App.tsx
│   │   └── components/
│   │       ├── DriversPage.tsx
│   │       ├── UpdatesPage.tsx
│   │       ├── BackupPage.tsx
│   │       └── SettingsPage.tsx
│   ├── database/                # SQLite + Scraper'lar
│   │   ├── db.ts
│   │   ├── schema.sql
│   │   └── scrapers/
│   │       ├── nvidia.ts
│   │       ├── amd.ts
│   │       └── intel.ts
│   └── shared/                  # Paylaşılan tipler
│       ├── types.ts
│       └── constants.ts
└── package.json
```

## 🔧 Desteklenen Üreticiler

| Üretici | Tip | Scraping Yöntemi |
|---------|-----|------------------|
| NVIDIA | GPU | XML API |
| AMD | GPU | Puppeteer |
| Intel | GPU/WiFi/BT | Puppeteer |
| Realtek | Audio | Planlanan |

## ⚙️ Güvenli Yükleme Akışı

```
1. Driver İndir (HTTPS)
       ↓
2. SHA256 Hash Doğrula
       ↓
3. Authenticode İmza Doğrula
       ↓
4. Admin Yetki Kontrolü
       ↓
5. DISM ile Mevcut Driver Yedekle
       ↓
6. Sistem Geri Yükleme Noktası Oluştur
       ↓
7. PnPUtil ile Driver Yükle
       ↓
8. Yüklemeyi Doğrula → Hata: Otomatik Rollback
       ↓
9. Tamamlandı ✓
```

## 📋 Yapılacaklar (Roadmap)

- [ ] Realtek Audio/Network scraper ekle
- [ ] Puppeteer ile dinamik scraping
- [ ] Otomatik güncelleme zamanlayıcı
- [ ] Birden fazla sürücü toplu güncelleme
- [ ] Driver sürüm geçmişi görüntüleme
- [ ] Güncelleme bildirimleri

## ⚠️ Uyarılar

- Driver güncellemeleri sistem kararlılığını etkileyebilir
- Her zaman güncelleme öncesi yedek alın
- Sadece güvenilir kaynaklardan driver indirin
- Uygulama yönetici yetkisi gerektirir

## 📄 Lisans

MIT License - Detaylar için [LICENSE](LICENSE) dosyasına bakın.
