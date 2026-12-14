# PartiKutusu — Gerçek Zamanlı Tarayıcı Parti Oyunu Platformu

Türkçe konuşan arkadaş grupları için indirme gerektirmeyen, 4 haneli oda koduyla girilen, sunucu yetkili (server-authoritative) parti oyunu platformu altyapısı.

## Mimari Özeti

```text
├── apps/
│   ├── server/          # Node.js + TypeScript + Socket.io (bellek içi oda & oyun motoru)
│   └── web/             # Next.js (App Router) + Tailwind CSS (mobil öncelikli koyu arayüz)
└── packages/
    └── shared/          # Ortak olay sabitleri, Zod şemaları, tipler ve GameModule arayüzü
```

- **Veritabanı yoktur:** Tüm odalar, oyuncu oturumları ve aktif oyun state'leri sunucu belleğinde (`Map`) tutulur.
- **Sunucu yetkilidir:** İstemci yalnızca doğrulanmış `action` gönderir; oyun kuralları, gizli bilgi dağıtımı ve zamanlayıcı (`onTick`) yalnızca sunucuda çalışır.
- **Gizli bilgi izolasyonu:** `getPublicState` tüm odaya yayınlanırken, `getPrivateState` yalnızca ilgili oyuncunun socket kanalına gönderilir.

## Yerel Kurulum ve Çalıştırma

### Gereksinimler

- Node.js 20+ (önerilen: v22/v24)
- pnpm (`npm install -g pnpm`)

### 1. Bağımlılıkları kur

```bash
pnpm install
```

### 2. Ortam değişkenlerini ayarla

[`.env.example`](./.env.example) dosyasını inceleyip yerel ihtiyacınıza göre `.env` (veya `apps/web/.env.local`) oluşturun:

- Geliştirmede `NEXT_PUBLIC_SERVER_URL` boş bırakılırsa istemci otomatik olarak `window.location.hostname:4000` adresine bağlanır (aynı Wi-Fi ağındaki telefondan test için idealdir).
- Üretimde (`NODE_ENV=production`) sunucuda `ALLOWED_ORIGINS` (joker `*` yasaktır), web tarafında ise `NEXT_PUBLIC_SERVER_URL` (`https://...`) zorunludur.

### 3. Tek komutla geliştirme sunucularını başlat

```bash
pnpm dev
```

Bu komut önce `@parti/shared` paketini derler, ardından `@parti/shared` (watch), `@parti/server` (`http://localhost:4000`) ve `@parti/web` (`http://localhost:3000`) süreçlerini eşzamanlı başlatır.

## Kalite, Test ve Duman Testi Komutları

```bash
pnpm test                         # Vitest birim ve Socket.io entegrasyon testleri
pnpm typecheck                    # Tüm çalışma alanlarında strict TypeScript kontrolü
pnpm lint                         # ESLint kontrolü
pnpm format:check                 # Prettier format kontrolü
pnpm build                        # shared -> server -> web üretim derlemesi
pnpm smoke http://localhost:4000  # Canlı/yerel sunucu duman testi + RTT ölçümü
```

## Deploy Rehberi (Tek Instance & Bellek İçi Mimari)

Tüm odalar sunucu belleğinde (`Map`) tutulduğu için **`apps/server` her zaman TEK INSTANCE (`numInstances: 1`) olarak çalıştırılmalıdır.** Yatay ölçekleme ve Redis adapter kapsam dışıdır; sunucu yeniden başlatıldığında veya yeni deploy alındığında açık odalar silinir.

Adım adım kurulum, Render + Vercel yapılandırması, duman testi ve sorun giderme için **[`DEPLOY.md`](./DEPLOY.md)** dosyasına bakın.

## Yeni Oyun Modülü Ekleme

1. `packages/shared/src/` içinde oyunun `actionSchema`, `settingsSchema` (opsiyonel), `TPublicState` ve `TPrivateState` tiplerini tanımlayın.
2. `apps/server/src/games/` altında `GameModule` arayüzünü implemente eden modülü yazın:
   - Zorunlu: `id`, `name`, `description`, `minPlayers`, `maxPlayers`, `actionSchema`, `createInitialState`, `handleAction`, `getPublicState`, `getPrivateState`, `isFinished`
   - Opsiyonel: `settingsSchema`, `onTick` (yalnızca oda `playing` fazındayken periyodik çalışır), `onPlayerLeave`, `onPlayerReturn`
3. Modülü `apps/server/src/games/registry.ts` içinde `createDefaultGameRegistry()` fonksiyonuna kaydedin.
4. `apps/web/src/components/games/` içinde oyunun arayüz bileşenini oluşturup `GameHost.tsx` switch bloğuna ekleyin.
