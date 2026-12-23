# PartiKutusu — Gerçek Zamanlı Tarayıcı Parti Oyunu Platformu

Türkçe konuşan arkadaş grupları için indirme gerektirmeyen, 4 haneli oda koduyla girilen, **+30 oyunlu** sunucu yetkili (server-authoritative) tarayıcı parti oyunu platformu.

## Mimari Özeti

```text
├── apps/
│   ├── server/          # Node.js + TypeScript + Socket.io (bellek içi oda & 30 oyun motoru)
│   └── web/             # Next.js (App Router) + Tailwind CSS + PWA (kod bölmeli koyu arayüz)
├── packages/
│   └── shared/          # Ortak olay sabitleri, Zod şemaları, içerik bankaları ve GameModule
└── scripts/
    └── smoke.ts         # 30 oyunluk yerel duman testi ve canlı sunucu sağlık/RTT ölçümü
```

- **Veritabanı yoktur:** Tüm odalar, oyuncu oturumları ve aktif oyun durumları sunucu belleğinde (`Map`) tutulur.
- **Sunucu yetkilidir:** İstemci yalnızca doğrulanmış `action` gönderir; oyun kuralları, gizli bilgi dağıtımı ve zamanlayıcı (`onTick`) yalnızca sunucuda çalışır.
- **Gizli bilgi izolasyonu:** `getPublicState` tüm odaya yayınlanırken, `getPrivateState` yalnızca ilgili oyuncunun socket kanalına gönderilir.
- **Güvenlik ve dayanıklılık:** Zod payload doğrulaması, IP/socket hız sınırları, küfür/uygunsuz içerik filtresi (host kapatabilir), oyun içi hata izolasyonu ve Next.js güvenlik/CSP başlıkları aktiftir.

## Yerel Kurulum ve Çalıştırma

### Gereksinimler

- Node.js 20+ (önerilen: v22/v24)
- `pnpm` (`12.29.0`)

### 1. Bağımlılıkları kur

```bash
pnpm install
```

### 2. Ortam değişkenlerini ayarla

[`.env.example`](./.env.example) dosyasını inceleyip yerel ihtiyacınıza göre `.env` (veya `apps/web/.env.local`) oluşturun:

| Değişken                 | Taraf    | Açıklama                                                                              |
| ------------------------ | -------- | ------------------------------------------------------------------------------------- |
| `PORT` / `HOST`          | `server` | Dinlenecek port (varsayılan `4000`) ve host (`0.0.0.0`)                               |
| `ALLOWED_ORIGINS`        | `server` | Virgülle ayrılmış izinli CORS origin'leri (üretimde zorunlu, `*` yasak)               |
| `ALLOW_VERCEL_PREVIEWS`  | `server` | `true` ise `VERCEL_PROJECT_PREFIX` ile eşleşen preview adreslerine izin verir         |
| `TRUST_PROXY_HOPS`       | `server` | Ters proxy arkasında gerçek istemci IP'si için atlanacak hop (üretimde `1`)           |
| `SENTRY_DSN`             | `server` | Opsiyonel sunucu hata izleme DSN (boşsa devre dışı)                                   |
| `NEXT_PUBLIC_SERVER_URL` | `web`    | Üretimde zorunlu Socket.io sunucu adresi (`https://...`); geliştirmede boşsa otomatik |
| `NEXT_PUBLIC_SITE_URL`   | `web`    | Kanonik SEO, `robots.txt` ve `sitemap.xml` için site adresi                           |
| `NEXT_PUBLIC_SENTRY_DSN` | `web`    | Opsiyonel istemci hata izleme DSN (boşsa devre dışı)                                  |

### 3. Tek komutla geliştirme sunucularını başlat

```bash
pnpm dev
```

Bu komut önce `@parti/shared` paketini derler, ardından `@parti/shared` (watch), `@parti/server` (`http://localhost:4000`) ve `@parti/web` (`http://localhost:3000`) süreçlerini eşzamanlı başlatır.

### Geliştirme Ortamı Test Botları

`NODE_ENV !== 'production'` iken host lobide **"+ Test Botu"** butonunu kullanarak (Mafya / Kasaba gibi 5+ oyuncu gerektiren oyunları tek cihazda denemek amacıyla) sahte bot oyuncular ekleyip temizleyebilir. Üretim ortamında sunucu bot isteklerini `UNAUTHORIZED` ile reddeder.

## Kalite, Test ve Duman Testi Komutları

```bash
pnpm test                         # Vitest birim, denetim ve Socket.io entegrasyon testleri
pnpm smoke                        # Yerel sunucu ayağa kaldırıp 30/30 oyunu sırayla oynatarak doğrular
pnpm smoke http://localhost:4000  # Canlı/yerel sunucu /health + gizli oyun + 20x RTT ölçümü
pnpm typecheck                    # Tüm çalışma alanlarında strict TypeScript kontrolü
pnpm lint                         # ESLint kontrolü
pnpm format:check                 # Prettier format kontrolü
pnpm build                        # shared -> server -> web üretim derlemesi
```

## Deploy Rehberi (Tek Instance & Bellek İçi Mimari)

Tüm odalar sunucu belleğinde (`Map`) tutulduğu için **`apps/server` her zaman TEK INSTANCE (`numInstances: 1`) olarak çalıştırılmalıdır.** Yatay ölçekleme ve Redis adapter kapsam dışıdır; sunucu yeniden başlatıldığında veya yeni deploy alındığında açık odalar silinir.

Adım adım kurulum, Render + Vercel yapılandırması, duman testi ve sorun giderme için **[`DEPLOY.md`](./DEPLOY.md)** dosyasına bakın.

## Yeni Oyun Modülü Ekleme (`GameModule` Mimarisi)

1. `packages/shared/src/` içinde `*_GAME_ID`, `*_MIN_PLAYERS`, `*_MAX_PLAYERS`, `actionSchema`, `settingsSchema` (opsiyonel), `TPublicState` ve `TPrivateState` tiplerini tanımlayıp `packages/shared/src/index.ts` üzerinden dışa aktarın.
2. `apps/server/src/games/` altında `GameModule` arayüzünü implemente eden modülü yazın:
   - Zorunlu: `id`, `name`, `description`, `minPlayers`, `maxPlayers`, `actionSchema`, `createInitialState`, `handleAction`, `getPublicState`, `getPrivateState`, `isFinished`
   - Opsiyonel: `minPlayersToContinue`, `settingsSchema`, `validateSettings`, `onTick`, `onPlayerLeave`, `onPlayerReturn`, `handleStream`, `getStreamSnapshot`, `getSnapshotKey`
3. Modülü `apps/server/src/games/registry.ts` içinde `createDefaultGameRegistry()` fonksiyonuna kaydedin.
4. `apps/web/src/components/games/` içinde oyunun arayüz bileşenini oluşturup `GameHost.tsx` içinde `next/dynamic` ile tanımlayın ve `switch` bloğuna bağlayın.
5. `apps/web/src/lib/gameCatalog.ts` ve `gameGuides.ts` dosyalarına oyunun meta verisini ve "Nasıl Oynanır?" rehberini ekleyin (`playersLabel` değerini `@parti/shared` sabitlerinden türetin).
6. `apps/server/src/__tests__/` altında birim testlerini yazın ve `pnpm test && pnpm smoke` çalıştırın.
