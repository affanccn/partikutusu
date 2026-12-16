# Parti Kutusu — Üretime Hazırlık (Production Hardening) Raporu

**Dal:** `chore/production-hardening`  
**Tarih:** 2026-12-16  
**Kapsam:** `packages/shared`, `apps/server`, `apps/web`, `scripts/smoke.ts`, `.github/workflows/ci.yml`

---

## 1. Faz Faz Bulunan Sorunlar ve Yapılan Düzeltmeler

### Faz 0: Keşif ve Başlangıç Durumu

- **Dal oluşturuldu:** `chore/production-hardening` dalı açıldı.
- **Tespit edilen uyumsuzluklar:**
  - `Bir İki` (`one-two`) oyununun katalog açıklaması ve rehberi eski kuralla ("1 ya da 2 seçerek elini boşalt") kalmıştı; gerçek sunucu mantığı (`oneTwoGame.ts`) ise "3-2-1 sonrası tek kez basma ve 300 ms çakışma elemesi" kuralına dayanıyordu.
  - İlk 5–7 oyunun (`secret-counter`, `spy-game`, `bluff-game`, `draw-game`, `mafia-game`) `MIN_PLAYERS`/`MAX_PLAYERS` sabitleri `@parti/shared` üzerinden dışa aktarılmamıştı ve `gameCatalog.ts` içinde oyuncu aralıkları elle yazılmıştı.
  - `RoomService.reconnectPlayer` içinde her yeniden bağlanmada yanlışlıkla `onRoomCreated` hook'u tetikleniyordu.
  - `useRoom.ts` içinde ilk bağlantı durumu doğrudan `'reconnecting'` olarak başlıyor ve `reconnect_failed` dinleyicisi cleanup sırasında temizlenmiyordu.
  - `/oda/[code]` rotası 30 oyunun tamamını statik olarak import ettiği için ilk yüklemede `75.1 kB` route JS (`230 kB` First Load JS) gönderiyordu; kapak JPG'leri ise ham `<img>` etiketleriyle (`~480–723 KB` dosya başı) servis ediliyordu.
  - `og-image.png`, PWA ikonları/manifest/SW, `/robots.txt`, `/sitemap.xml`, `/gizlilik`, `not-found.tsx`, `error.tsx` ve CSP/güvenlik başlıkları eksikti.

### Faz 1: Sunucu, Gerçek Zamanlı Altyapı ve Güvenlik (`641748a`)

- **`packages/shared`**:
  - `SECRET_COUNTER_*`, `SPY_*`, `BLUFF_*`, `DRAW_*`, `MAFIA_*` için `MIN_PLAYERS`/`MAX_PLAYERS` sabitleri tanımlanıp dışa aktarıldı.
  - `nicknameSchema` içine görünmez/kontrol karakteri engeli (`FORBIDDEN_TEXT_CHARS_RE`) ve ardışık boşluk temizliği eklendi.
  - Kelime sınırı tabanlı Türkçe küfür filtresi (`packages/shared/src/profanityFilter.ts`: `containsProfanity`, `maskProfanity`) eklendi.
  - `LOBBY_SET_PROFANITY_FILTER`, `LOBBY_DEV_ADD_BOT`, `LOBBY_DEV_REMOVE_BOTS` olay ve şemaları eklendi.
- **`apps/server`**:
  - `reconnectPlayer` içindeki hatalı `onRoomCreated` çağrısı kaldırıldı.
  - `createInitialState`, `handleAction`, `handleStream`, `onTick`, `onPlayerLeave`, `onPlayerReturn`, `getPublicState`, `getPrivateState` çağrıları `try/catch` ile izole edildi; oyun içi beklenmeyen bir hata sunucuyu düşürmek yerine odayı güvenle lobiye döndürüp bildirim gönderir.
  - Küfür filtresi oda kurulumu, katılımı ve metin aksiyonlarında aktif edildi; host lobi ayarından kapatıp açabilir.
  - Yalnızca geliştirme/test ortamında çalışan test botu ekleme/silme (`addDevBot`, `removeDevBots`) eklendi (`isProduction: true` iken `UNAUTHORIZED` ile reddedilir).
  - `process.on('uncaughtException')` / `unhandledRejection` koruyucuları ve opsiyonel `SENTRY_DSN` hata kancası (`apps/server/src/monitoring.ts`) eklendi.

### Faz 2: 30 Oyun Denetimi, İçerik Temizliği ve Smoke Testi (`58cae3d`)

- **`Bir İki` tutarlılığı:** `apps/web/src/lib/gameCatalog.ts` ve `gameGuides.ts` gerçek `oneTwoGame.ts` kurallarına göre güncellendi.
- **Dinamik oyuncu sınırları:** `gameCatalog.ts` içindeki 30 oyunun `minPlayers`, `maxPlayers` ve `playersLabel` alanları tamamen `@parti/shared` sabitlerinden türetildi.
- **İçerik bankaları:** `closestQuestions.ts` içindeki belirsiz `cq-42` çıkarıldı; `sortSets.ts` içindeki `ss-29` ve `ss-30` setleri doğrulanmış matematiksel/zaman birimi setleriyle yenilendi (30/30 set doğrulandı).
- **Otomatik denetim & 30 oyunluk duman testi:** `apps/server/src/__tests__/allGamesAudit.test.ts` eklendi ve `scripts/smoke.ts` argümansız çalıştırıldığında yerel sunucu ayağa kaldırıp 30/30 oyunu sırayla oynatacak şekilde genişletildi (URL verildiğinde uzak `/health` + `20x RTT` modu korunur).

### Faz 3: Tasarım, Görseller, Bağlantı UX ve Eksik Sayfalar (`7995bcc`)

- **`next/image` optimizasyonu:** `apps/web/src/components/GameCoverImage.tsx` ve `next.config.ts` (`images.formats: ['image/avif', 'image/webp']`) ile kapak görselleri modernize edildi (SVG dosyalar için `unoptimized` korundu).
- **Bağlantı UX:** `useRoom.ts` içine `'connecting'` durumu eklendi, `reconnect_failed` dinleyici sızıntısı giderildi ve ana sayfadaki soğuk başlatma uyarısı yalnızca ilk 4 saniyeden sonra veya bağlantı koptuğunda görünecek şekilde yumuşatıldı.
- **Lobi & Oyun içi UX:** Web Share API destekli `Paylaş` butonu, host `Küfür Filtresi` anahtarı, dev-only `+ Test Botu`/`Botları Sil` kontrolleri, oyun içi açılıp kapanabilir `Nasıl Oynanır?` rehberi ve opsiyonel (varsayılan kapalı) ses/titreşim geri bildirimi eklendi.
- **Sayfalar & Footer:** `not-found.tsx`, `error.tsx`, `gizlilik/page.tsx` ve `layout.tsx` alt bilgisi (`Gizlilik & Kullanım`, `Geri Bildirim`, `v0.1.0`) eklendi.

### Faz 4: Mobil Uyumluluk ve PWA (`44e768c`)

- `layout.tsx` içine `viewportFit: 'cover'` ve safe-area alt boşluğu; `globals.css` içine `touch-action: manipulation`, `:focus-visible` ve `color-scheme: dark` eklendi.
- 7 oyun/lobi bileşenindeki `<input>`/`<textarea>` alanları iOS Safari otomatik yakınlaştırmasını önlemek için `text-base` (16px) boyutuna çekildi.
- `SortGameView.tsx`: dokun-seç/dokun-yer değiştir (tap-to-swap) + 44×44px (`h-11 w-11`) sıralama butonları eklendi.
- `WhereIsGameView.tsx`: `+` / `-` / `Sıfırla` butonları, tek parmak sürükleme ve çift parmak pinch-zoom (`1x`–`3x`) eklendi.
- `OneCardGameView.tsx`: kart eli dar ekranlarda yatay kaydırılabilir (`snap-x overflow-x-auto`) ve büyük dokunma hedefli hale getirildi.
- `useWakeLock.ts`: oyun sürerken ekranın kapanmasını önleyen Wake Lock kancası bağlandı.
- PWA dosyaları eklendi: `manifest.webmanifest`, statik-only `sw.js` (WebSocket ve `/oda/` hariç), `PwaRegister.tsx`, gerçek PNG `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` ve `og-image.png` (`1200x630`).

### Faz 5: Performans, Kod Bölme ve Güvenlik Başlıkları (`e2893cf`)

- `GameHost.tsx` içindeki 30 oyun arayüzünün tamamı `next/dynamic(..., { ssr: false })` ile kod bölmeli (route-level code splitting) hale getirildi.
- `next.config.ts` içine `compress: true`, `poweredByHeader: false`, `/images/*` ve `/icons/*` için `public, max-age=31536000, immutable`, `/sw.js` için `no-cache, no-store, must-revalidate` ve `Content-Security-Policy` + `X-Frame-Options: DENY` + `X-Content-Type-Options: nosniff` + `Referrer-Policy` + `Permissions-Policy` başlıkları eklendi.
- Yerel `next start` üzerinde `/` (`200`, CSP & güvenlik başlıkları aktif), `/icons/icon-192.png` (`200`, `immutable`) ve `/sw.js` (`200`, `no-store`) HTTP doğrulaması yapıldı.

### Faz 6: SEO, Paylaşım ve Erişilebilirlik (`847642e`)

- `robots.ts` (`/` ve `/gizlilik` açık, `/oda/` kapalı), `sitemap.ts` ve `oda/[code]/layout.tsx` (`robots: { index: false, follow: false }`) eklendi.
- `layout.tsx` içine `metadataBase`, `canonical`, `og-image.png`, Twitter `summary_large_image`, `WebApplication` JSON-LD ve klavyeyle erişilebilen `İçeriğe geç` bağlantısı eklendi.

### Faz 7: Dağıtım, İzleme, CI ve Dokümantasyon

- `.github/workflows/ci.yml` içine `pnpm smoke` (30 oyunluk canlı Socket.io duman testi) eklendi.
- `.env.example` ve `README.md` yeni değişkenler (`NEXT_PUBLIC_SITE_URL`, `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`), dev-bot kullanımı ve güncel `GameModule` ekleme adımlarıyla güncellendi.

---

## 2. Önce / Sonra Ölçüm Tablosu

| Metrik                                     | Önce (Başlangıç)               | Sonra (Faz 7 Sonu)                    | Değişim                        |
| ------------------------------------------ | ------------------------------ | ------------------------------------- | ------------------------------ |
| Vitest Test Dosyası                        | 40                             | **41**                                | +1 (`allGamesAudit.test.ts`)   |
| Geçen Test Sayısı                          | 116                            | **148**                               | +32 (`roomService` + 31 audit) |
| Smoke Test Kapsamı                         | Yalnızca uzak `secret-counter` | **30/30 oyun uçtan uca** + uzak mod   | Tam kapsam                     |
| `/` Sayfa JS Boyutu                        | 6.89 kB                        | **6.11 kB**                           | -11.3%                         |
| `/oda/[code]` Route JS                     | 75.1 kB                        | **26.6 kB**                           | **-64.6%**                     |
| `/oda/[code]` First Load JS                | 230 kB                         | **190 kB**                            | **-40 kB (-17.4%)**            |
| `/gizlilik`, `/robots.txt`, `/sitemap.xml` | Yok                            | Statik (`138 B – 168 B`)              | Eklendi                        |
| Güvenlik & Cache Başlıkları                | Yok                            | CSP, XFO, XCTO, `immutable` varlıklar | Eklendi & doğrulandı           |

---

## 3. Test ve Doğrulama Sonuçları (Son Çalıştırma)

- `pnpm format:check`: **Geçti** (Tüm dosyalar Prettier stiline uygun)
- `pnpm lint`: **Geçti** (0 hata, 0 uyarı)
- `pnpm typecheck`: **Geçti** (`@parti/shared`, `@parti/server`, `@parti/web`)
- `pnpm test`: **Geçti** (`41` dosya, `148` test geçti, `0` hata)
- `pnpm build`: **Geçti** (`@parti/shared`, `@parti/server` `519.80 KB`, `@parti/web` `7/7` sayfa)
- `pnpm smoke`: **Geçti** (`30/30` oyun yerel Socket.io sunucusu üzerinde oluşturuldu, başlatıldı, public/private state doğrulandı ve lobiye dönüldü)

---

## 4. Yapılamayanlar ve Nedenleri

1. **Lighthouse (mobil) ve Playwright Çoklu Ekran Görüntüsü Denetimi:**
   - **Neden:** Bu ortamda `lighthouse` ve `playwright` CLI araçları kurulu değildir; ayrıca mevcut `chrome.exe --headless` ikilisi Windows sandbox kısıtları nedeniyle (`0x80000003`) başlatılamamıştır.
   - **Ne yapılmalı:** Değişiklikleri `main`/canlıya dağıttıktan sonra kendi bilgisayarınızda `npx lighthouse https://partikutusu.vercel.app --preset=perf --view` (veya Chrome DevTools → Lighthouse Mobile) çalıştırarak canlı LCP/CLS/INP skorlarını doğrulayın.
2. **Gerçek Telefon (iOS Safari / Android Chrome) Elle Testi:**
   - **Neden:** Fiziksel mobil cihaza erişim yoktur.
   - **Ne yapılmalı:** Aynı Wi-Fi veya canlı Vercel URL'si üzerinden iPhone/Android tarayıcısından çizim tuvali, `Sırala` dokun-yer değiştir, `Nerede?` yakınlaştırma ve klavye açıkken form görünürlüğünü deneyin.
3. **Canlı Render / Vercel Ortamına Push ve Deploy:**
   - **Neden:** Uzak git push, Render veya Vercel hesap kimlik bilgilerine erişim yoktur; çalışma kuralları gereği gizli anahtar talep edilmemiştir.

---

## 5. Bilinen Kısıtlar

- **Tek Instance Bellek İçi Mimari:** Tüm odalar ve aktif oyunlar `apps/server` belleğinde (`Map`) tutulur; yatay ölçekleme ve Redis adapter kapsam dışıdır. Sunucu yeniden başlatıldığında açık odalar kapanır.
- **Ücretsiz Plan Soğuk Başlatma:** Render Free planı kullanılıyorsa hareketsizlik sonrası ilk bağlantı 30–60 saniye sürebilir (istemcide bekleme/tekrar dene arayüzü mevcuttur).
- **Sentry İzleme Kancaları:** `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` şu an yapılandırılmış log ve konsol sınırında çalışan hafif kancalardır; tam Sentry SDK olay gönderimi için ilgili paketin eklenmesi gerekir (anahtar yoksa uygulamayı etkilemez).

---

## 6. Senin Yapman Gereken Elle Adımlar

1. **Değişiklikleri inceleyip birleştirin ve gönderin:**
   ```bash
   git checkout main
   git merge chore/production-hardening
   git push origin main
   ```
2. **Vercel (`apps/web`) Ortam Değişkenlerini Kontrol Edin:**
   - `NEXT_PUBLIC_SERVER_URL`: Oyun sunucusunun `https://...` adresi (ör. `https://parti-kutusu-server.onrender.com`).
   - `NEXT_PUBLIC_SITE_URL`: `https://partikutusu.vercel.app`.
   - İsteğe bağlı: `NEXT_PUBLIC_SENTRY_DSN`.
3. **Render / Node Sunucu (`apps/server`) Ortam Değişkenlerini Kontrol Edin:**
   - `ALLOWED_ORIGINS`: `https://partikutusu.vercel.app` (özel domain varsa virgülle ekleyin).
   - `TRUST_PROXY_HOPS`: `1`.
   - İsteğe bağlı: `SENTRY_DSN`.
4. **Canlı Doğrulama:**
   - Deploy tamamlandıktan sonra `pnpm smoke https://parti-kutusu-server.onrender.com` komutunu çalıştırın.
   - `https://partikutusu.vercel.app` adresini telefondan açıp PWA yükleme, 4 haneli oda kurma ve ses/dokunma akışlarını test edin.

---

## Tur 2 — Mobil, Güvenlik, Performans, Erişilebilirlik ve CSP Denetimi

**Dal:** `chore/hardening-round-2` (başlangıç: `chore/production-hardening` / `dff2dac`, önceki turun Faz 7 dahil tüm commit'leri doğrulandı)  
**Tarih:** 2026-12-16  
**Commit'ler:** `bf34274`, `b2855b8`, `bbcbcfa`, `031291f` + son doğrulama/rapor commit'i

### 1. Yapılan İyileştirmeler (Madde 1–9)

1. **Çizim Oyunları Mobil (`bf34274`):**
   - `apps/web/src/components/games/DrawingCanvas.tsx`: Pointer Events + `setPointerCapture` + `onLostPointerCapture`, açık `touch-action: none` (inline + Tailwind `touch-none`), `devicePixelRatio` yüksek çözünürlük & `ResizeObserver` + `window` `resize` ile oran korumalı (`0..1000` mantıksal tuval) ölçekleme doğrulandı.
   - Avuç içi ve çoklu dokunma reddi eklendi (`shouldRejectTouchPointer`: `!isPrimary`, eşzamanlı ikinci parmak ve `> 45 px` temas reddedilir).
   - İstemci nokta üst sınırı (`maxPoints`: `Çiz & Tahmin Et` için `20.000`, `Çizim Telefonu` için `TELEPHONE_MAX_POINTS_ACTIVE = 6.000`), `85 ms` batch throttle ve tüm araç butonlarında `>= 44 px` (`min-h-[44px] min-w-[44px]`, 4 sütunlu renk paleti) dokunma hedefleri + `aria-label`/`aria-pressed` eklendi.
   - `apps/web/src/__tests__/DrawingCanvas.test.tsx` (4 bileşen/birim testi) ile doğrulandı.

2. **Diğer Dokunmatik Oyunlar (`bf34274`):**
   - `apps/web/src` taramasında `onMouse*` kullanımı `0` olarak doğrulandı.
   - `WhoSaidGameView.tsx`: `MATCHING` fazına dokun-seç-yerleştir (önce yazar çipini seçip cevaba tek dokunuşla atama) alternatifi, `min-h-[44px]` ve `aria-pressed` eklendi.
   - `StoryChainGameView.tsx`: `Sesli Oku` ve `Kalp Ver` butonları `min-h-[44px]` dokunma hedefi ve `aria-pressed` ile güncellendi.

3. **Yenileme ve Bağlantı Kopması (`b2855b8`):**
   - `apps/web/src/hooks/useRoom.ts`: `visibilitychange`, `pageshow`, `online` ve `connect` tetikleyicilerinin eşzamanlı çakışmasını önlemek için `isReconnectingRef` kilidi ve `KICKED_FROM_ROOM` işleme eklendi.
   - `apps/server/src/__tests__/hardeningRound2.test.ts`: Oyun ortasında (`spy-game`) bağlantısı kopan oyuncunun aynı oturum kimliğiyle geri dönüp hem public hem gizli rol state'ini geri aldığı gerçek Socket.io testiyle doğrulandı.

4. **Sunucu Güvenliği ve Zamanlama (`b2855b8`):**
   - **Oda kodu brute-force koruması:** `registerHandlers.ts` içinde `ROOM_RECONNECT` olayı da `AbuseGuard` (`isJoinBlocked` / `recordFailedJoin`) korumasına alındı.
   - **Fail-closed dev bot koruması:** `RoomService.isDevBotAllowed()` hem `config.nodeEnv` hem `!config.isProduction` hem de `process.env.NODE_ENV !== 'production'` şartlarını birlikte arar; yanlış yapılandırmada kapalı kalır.
   - **Zamanlama oyunları:** `timingGame`, `faucetGame`, `oneTwoGame`, `waterFightGame`, `oneCardGame`, `bombGame` istemci zaman damgası kullanmaz; `Dakik`, `Musluk` ve `Bomba` için sahte istemci alanlarının yoksayıldığı sunucu saati testleri eklendi.
   - **Küfür filtresi yanlış pozitif testleri:** `Hamit`, `Sevgi`, `Amasya`, `Sikke`, `Sıkı`, `Emre`, `Deniz`, `Gamze`, `Mert`, `Bora`, `Kahraman`, `Çiçek` gibi masum Türkçe isim/kelimelerin engellenmediği doğrulandı.

5. **Lobi & Atılma Engeli (`b2855b8`):**
   - `/oda/1234` davet rotasının kodu kilitleyip takma ad istediği ve `ROOM_NOT_FOUND`, `ROOM_FULL`, `GAME_ALREADY_STARTED` hatalarını Türkçe gösterdiği bileşen testiyle teyit edildi.
   - `ERROR_CODES.KICKED_FROM_ROOM` ve `ServerRoom` üzerinde `kickedPlayerIds`, `kickedSocketIds`, `kickedNormalizedNicknames` eklendi: atılan oyuncu sebebini görür ve aynı odadan çıkarıldıktan sonra eski oturumuyla, açık soketiyle veya aynı takma adla geri dönemez (aynı Wi-Fi'daki diğer arkadaşlar etkilenmez).

6. **Performans, Self-Host Font ve Bundle Analizi (`bbcbcfa`):**
   - `Plus Jakarta Sans` (`latin` + `latin-ext`, `400/600/700/800`, `display: 'swap'`) 8 `.woff2` dosyası (`~10.6–12.2 KB`/dosya) `apps/web/src/app/fonts/` altına alınıp `next/font/local` ile self-host edildi; kullanılmayan `@fontsource/plus-jakarta-sans` ve `@vitejs/plugin-react` bağımlılıkları kaldırıldı.
   - Ana sayfa marquee şeridindeki tekrarlanan ikinci grup `aria-hidden="true"` ve odaklanmayan `<div>` öğeleriyle işaretlenip görsellere `loading="lazy"` + `decoding="async"` eklendi.
   - `@next/bundle-analyzer` `apps/web/next.config.ts` içine `ANALYZE=true` bayrağıyla eklendi.

7. **Tasarım ve Kapak Tutarlılığı (`bbcbcfa`, `031291f`):**
   - Ana sayfa, lobi seçili oyun önizlemesi, lobi 30-oyun ızgarası ve `GameHost` başlık kartındaki tüm kapaklar (`.jpg` + `.svg`) ortak `aspect-[4/3]` oranına, aynı çerçeve/köşe/gölge stiline, CLS önleyici boyutlara ve anlamlı `${game.name} oyun kapağı` `alt` metnine hizalandı.

8. **Erişilebilirlik (`031291f`):**
   - `GameHost.tsx` ve `PartyGameOverCard` içine faz değişimi ve oyun sonu kazanan duyurusu için `sr-only` `role="status" aria-live="polite" aria-atomic="true"` bölgeleri; `page.tsx` ve `JoinRoomCard.tsx` hatalarına `aria-live="polite"` eklendi; `globals.css` `:focus-visible` odak halkası doğrulandı.
   - `apps/web/src/__tests__/a11yAndCsp.test.tsx`: `axe-core` ile `JoinRoomCard`, `ConnectionBadge`, `DrawingCanvas`, `WhoSaidGameView` ve `PartyGameOverCard` tarandı (`0` ihlal) ve 6 koyu tema renk çifti için WCAG AA (`>= 4.5:1`) kontrast oranı doğrulandı.

9. **CSP Doğrulaması (`031291f`):**
   - `apps/web/src/lib/csp.ts` (`buildContentSecurityPolicy`) çıkarıldı; `NEXT_PUBLIC_SERVER_URL` verildiğinde `connect-src` içine hem `https://<host>` hem `wss://<host>` (geliştirmede `http://` + `ws://`) açıkça eklenir ve Next.js için `script-src 'self' 'unsafe-inline'` ile `style-src 'self' 'unsafe-inline'` korunur.
   - Canlı yerel doğrulama: `NODE_ENV=production` sunucu (`:4099`) ve `next start` (`:3099`, `NEXT_PUBLIC_SERVER_URL=https://parti-kutusu-server.onrender.com`) çalıştırılıp `/` (`200`), `/oda/1234` (`200`) ve `/health` (`200`) yanıtları doğrulandı:
     `Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://parti-kutusu-server.onrender.com wss://parti-kutusu-server.onrender.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`

---

### 2. İstemci Olayları Zod Doğrulama Denetimi (17/17 Olay)

| İstemci Olayı              | Zod Şeması (`packages/shared/src/schemas.ts`) | Ek Sunucu Kontrolü                                     |
| -------------------------- | --------------------------------------------- | ------------------------------------------------------ |
| `room:create`              | `createRoomSchema`                            | `rateLimiter` + `AbuseGuard.consumeRoomCreate` + küfür |
| `room:join`                | `joinRoomSchema`                              | `rateLimiter` + `AbuseGuard` brute-force + kick/küfür  |
| `room:reconnect`           | `reconnectRoomSchema`                         | `rateLimiter` + `AbuseGuard` brute-force + token/kick  |
| `room:leave`               | `leaveRoomSchema`                             | `rateLimiter`                                          |
| `lobby:setReady`           | `setReadySchema`                              | `rateLimiter` + oda üyeliği                            |
| `lobby:setColor`           | `setColorSchema`                              | `rateLimiter` + enum (`PLAYER_COLOR_IDS`)              |
| `lobby:transferHost`       | `transferHostSchema`                          | `rateLimiter` + `requireHost`                          |
| `lobby:setProfanityFilter` | `setProfanityFilterSchema`                    | `rateLimiter` + `requireHost`                          |
| `lobby:devAddBot`          | `devAddBotSchema`                             | `rateLimiter` + `requireHost` + `isDevBotAllowed()`    |
| `lobby:devRemoveBots`      | `devRemoveBotsSchema`                         | `rateLimiter` + `requireHost` + `isDevBotAllowed()`    |
| `lobby:selectGame`         | `selectGameSchema`                            | `rateLimiter` + `requireHost` + lobby fazı             |
| `lobby:updateSettings`     | `updateGameSettingsSchema` + `settingsSchema` | `rateLimiter` + `requireHost` + lobby fazı             |
| `lobby:kick`               | `kickPlayerSchema`                            | `rateLimiter` + `requireHost` + kendini atma engeli    |
| `game:start`               | `startGameSchema` + `settingsSchema`          | `rateLimiter` + `requireHost` + oyuncu/hazır kontrol   |
| `game:action`              | `gameActionSchema` + modül `actionSchema`     | `rateLimiter` + faz/sıra/yetki kontrolü                |
| `game:stream`              | `gameStreamSchema` + akış şeması              | `streamRateLimiter` + çizen/faz/turnId/nokta sınırı    |
| `game:returnToLobby`       | `returnToLobbySchema`                         | `rateLimiter` + `requireHost`                          |

Doğrulanmayan istemci olayı: **0**.

---

### 3. Performans, Bundle ve Görsel Ölçümleri (Tur 2)

- **Next.js Üretim Derlemesi (`next build`):**
  - `/`: `6.17 kB` route JS (`166 kB` First Load JS)
  - `/oda/[code]`: `27 kB` route JS (`190 kB` First Load JS)
  - `/gizlilik`: `168 B` (`107 kB` First Load JS)
  - Paylaşılan First Load JS: `103 kB`
- **En Büyük 5 İstemci Bağımlılığı (`@next/bundle-analyzer`, `.next/analyze/client.html`):**
  1. `next`: `492.8 KB` parsed (`205.9 KB` gzip) — framework çekirdeği
  2. `react-dom`: `202.4 KB` parsed (`63.8 KB` gzip) — React render motoru
  3. `lucide-react`: `70.5 KB` parsed (`47.2 KB` gzip) — ikonlar (tree-shaken)
  4. `zod`: `55.3 KB` parsed (`12.5 KB` gzip) — `@parti/shared` doğrulama şemaları
  5. `socket.io-client`: `40.6 KB` parsed (`12.4 KB` gzip) — gerçek zamanlı WebSocket katmanı
     _(Gereksiz paketler `@fontsource/plus-jakarta-sans` ve `@vitejs/plugin-react` kaldırıldı.)_
- **Görsel Envanteri (`apps/web/public/images`):**
  - Toplam: `44` dosya (`11.325,7 KB`); oyun kapakları (`public/images/games/`): `41` dosya (`10.731,5 KB` — `18` `.jpg` = `10.692,4 KB`, `23` `.svg` = `39,2 KB`).
  - En büyük 5 kapak: `mafia-game.jpg` (`706.6 KB`), `delay.jpg` (`695.6 KB`), `secret-counter.jpg` (`667.7 KB`), `herd.jpg` (`667.5 KB`), `one-clue.jpg` (`650.4 KB`). _(Vercel/Next Image Optimization bu JPG'leri AVIF/WebP + responsive boyutlarda servis eder; yine de ileride kaynak JPG'leri sıkıştırmak depo boyutunu düşürecektir.)_

---

### 4. Tur 2 + Canlı Botlar & Playwright Doğrulama Sonuçları

- **Canlı Lobi Botları (`bef8f6a`):** Host canlı sitede lobiden **Botlarla Doldur (+N)** / **+ Bot Ekle** / **Botları Çıkar** kontrolleriyle tek başına tüm oyunları deneyebilir; sunucu Bot AI motoru (`apps/server/src/bots/botAI.ts`) 30/30 oyunda geçerli hamleler üretir ve tüm insanlar çıkınca botlar otomatik temizlenir.
- **Playwright Gerçek Tarayıcı Doğrulaması (Chromium, `390x844`, `hasTouch: true`, `NODE_ENV=production`):**
  - Ana sayfa yükleme → WebSocket `Bağlı` → oda kurma → lobide bot ekleme (`Bot Ada`) → oyun başlatma → sayfa yenileme (`reconnectedOk: true`) → misafir bağlamında `/oda/9999` kod doldurma akışı uçtan uca geçti.
  - Gerçek tarayıcı konsolu: `cspViolations: []`, `consoleErrors: []`, `pageErrors: []`.
- `pnpm format:check`: **Geçti** (Tüm dosyalar Prettier stiline uygun)
- `pnpm lint`: **Geçti** (`0` hata, `0` uyarı)
- `pnpm typecheck`: **Geçti** (`@parti/shared`, `@parti/server`, `@parti/web`)
- `pnpm test`: **Geçti** (`@parti/server`: `43` dosya / `158` test + `@parti/web`: `2` dosya / `10` test = toplam **`45` dosya, `168` test geçti, `0` hata**)
- `pnpm build`: **Geçti** (`@parti/shared`, `@parti/server` `576.60 KB`, `@parti/web` `7/7` sayfa; `/` `6.18 kB` / `166 kB`, `/oda/[code]` `27.4 kB` / `191 kB`)
- `pnpm smoke`: **Geçti** (`30/30` oyun yerel Socket.io üzerinde başlatma, state ve lobiye dönüş doğrulamasından geçti)

---

### 5. Kalan Elle Doğrulama Adımları

1. **Lighthouse Mobile:** Deploy sonrası canlı URL (`https://partikutusu.vercel.app`) üzerinde Chrome DevTools → Lighthouse Mobile skorlarını kontrol et.
2. **Fiziksel Telefon Testi:** Gerçek iOS/Android cihazda `Çiz & Tahmin Et` ve `Çizim Telefonu` parmak çizimi, iki parmak/avuç içi engeli, ekran kilitleyip açma sonrası odaya dönüş ve `/oda/1234` davet linkini doğrula.
