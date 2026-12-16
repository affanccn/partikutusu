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

---

## Yüksek mi Düşük mü?

`feat/higher-lower` dalında **Parti Kutusu** platformuna 31. oyun olarak hem **tek kişilik odasız rekor modu** (`/yuksek-dusuk` ve `/yuksek-dusuk/[kategori]`) hem de **2–4 kişilik sunucu-yetkili çok oyunculu oda modu** (`higher-lower`) eklendi.

### 1. Mimari ve Teknik Kararlar

- **Paket Ayrımı ve Dinamik Yükleme (Bundle Korunumu):**
  - `@parti/shared` ana girişi yalnızca tipleri, Türkçe sayı biçimlendiriciyi, saf eşleştirme motorunu ve hafif kategori üst-verisini (`HIGHER_LOWER_CATEGORIES_META`) dışa aktarır; hiçbir kategori öğe dizisi ana pakete girmez.
  - `@parti/shared/higher-lower/loader` alt-yolu her kategoriyi ayrı dinamik `import('./categories/<id>')` chunk'ı (her biri ~3,5–5,4 KB) olarak yalnız istendiğinde yükler. Karışık modda bile tüm kategoriler aynı anda indirilmez, sıradaki kategori arka planda tekil olarak önceden yüklenir.
  - `@parti/shared/higher-lower/all` alt-yolu yalnızca senkron `GameModule.createInitialState` gerektiren `apps/server` ve `scripts/checkHigherLowerData.ts` tarafından kullanılır; `apps/web` içinden hiçbir yerde import edilmez.
- **Tolerans Modeli (`minRatio` + `minDiff`):**
  - Çarpımsal büyüklüklerde (nüfus, ağırlık, hasılat, alan vb.) `minRatio` 1.25–1.40 arasında tutulur.
  - Takvim yılları (`film-yili`, `tarihi-olay-yili` vb.), IMDb puanı ve basketbolcu boyu gibi dar oranlı/eklemeli ölçeklerde `minDiff` (ör. `≥ 3–10 yıl`, `≥ 0,4 IMDb`, `≥ 6 cm`) uygulanır. Eşit değerli öğeler hiçbir zaman yan yana gelmez.
  - Zorluk eğrisi seri/tur ilerledikçe eşiği daraltır (`DEFAULT_DIFFICULTY_CURVE`), öğeler tükenene kadar tekrar etmez ve son karşılaştırma penceresi ile güvenli döngüye girer.
- **Spoiler ve Hile Koruması:**
  - Çok oyunculu `GUESSING` fazında `getPublicState` sağ kartın `value`, `formattedValue` ve ipucu içerebilecek `note` alanlarını ASLA göndermez; diğer oyuncuların seçimleri gizli kalır (`submittedCount/aliveCount` hariç).
  - Süre dolumu, çift gönderim, elenmiş oyuncu hamlesi ve host dışı `NEXT_ROUND` sunucuda `INVALID_ACTION` / `NOT_HOST` ile reddedilir.
  - `apps/server/src/bots/botAI.ts` içine `higher-lower` bot desteği eklendi (31/31 canlı bot uyumluluğu).
- **SEO ve Statik Üretim (SSG):**
  - `/yuksek-dusuk` ve 45 adet `/yuksek-dusuk/[kategori]` (`karisik` + 44 kategori) sayfası `generateStaticParams` ile tamamen statik (`○` / `● SSG`) üretilir; her birinin benzersiz `Metadata`, `canonical`, `Game` JSON-LD ve `sitemap.xml` kaydı vardır.

### 2. Kategori ve Veri Özeti (44 Kategori • 1.569 Öğe • 24.010 Geçerli Çift)

Tüm kategoriler `pnpm data:check` (`scripts/checkHigherLowerData.ts`, CI'a eklendi) ile şema, benzersizlik, pozitif sonlu değer, minimum öğe sayısı (`≥ 25`), geçerli çift sayısı (`≥ 50`) ve her öğenin en az 1 eşleşmesi açısından otomatik doğrulanır.

| Grup           | Kategori (`id`)                                     | Öğe | Tolerans           | Yaklaşık | Kaynak & Yıl                          |
| -------------- | --------------------------------------------------- | --: | ------------------ | :------: | ------------------------------------- |
| Coğrafya       | `ulke-nufusu` (Ülke Nüfusu)                         |  43 | `×1.35`            |   Evet   | BM / Dünya Bankası (2024)             |
| Coğrafya       | `ulke-yuzolcumu` (Ülke Yüzölçümü)                   |  44 | `×1.25`            |  Hayır   | BM / CIA World Factbook (2024)        |
| Coğrafya       | `dunya-sehir-nufusu` (Dünya Şehirlerinin Nüfusu)    |  36 | `×1.40`            |   Evet   | BM Kentsel Alan Tahminleri (2024)     |
| Coğrafya       | `turkiye-il-nufusu` (Türkiye İllerinin Nüfusu)      |  41 | `×1.25`            |  Hayır   | TÜİK ADNKS (2024)                     |
| Coğrafya       | `dag-yukseklikleri` (Dağ Yükseklikleri)             |  35 | `×1.25`            |  Hayır   | Coğrafya Kurumları (2024)             |
| Coğrafya       | `nehir-uzunluklari` (Nehir Uzunlukları)             |  32 | `×1.25`            |   Evet   | Britannica / Atlaslar (2024)          |
| Coğrafya       | `gol-yuzolcumu` (Göl Yüzölçümü)                     |  30 | `×1.30`            |   Evet   | Uluslararası Göl Verileri (2024)      |
| Coğrafya       | `ada-yuzolcumu` (Ada Yüzölçümü)                     |  32 | `×1.25`            |  Hayır   | BM / Atlas Verileri (2024)            |
| Coğrafya       | `nufus-yogunlugu` (Nüfus Yoğunluğu)                 |  33 | `×1.35`            |   Evet   | Dünya Bankası / BM (2024)             |
| Coğrafya       | `kisi-basi-gelir` (Kişi Başı GSYH)                  |  36 | `×1.40`            |   Evet   | IMF / Dünya Bankası nominal (2024)    |
| Mimari         | `gokdelen-yuksekligi` (Gökdelen Yüksekliği)         |  34 | `×1.25`            |  Hayır   | CTBUH (2024)                          |
| Mimari         | `kopru-uzunlugu` (Asma Köprü Ana Açıklığı)          |  28 | `×1.25`            |  Hayır   | Resmî Mühendislik Kayıtları (2024)    |
| Mimari         | `bina-kat-sayisi` (Bina Kat Sayısı)                 |  30 | `×1.25`            |  Hayır   | CTBUH (2024)                          |
| Mimari         | `stadyum-kapasitesi` (Stadyum Kapasitesi)           |  37 | `×1.25`            |   Evet   | FIFA / UEFA / Kulüp Kayıtları (2024)  |
| Hayvanlar      | `hayvan-agirligi` (Hayvan Ağırlığı)                 |  35 | `×1.40`            |   Evet   | Zooloji Ansiklopedileri (2024)        |
| Hayvanlar      | `hayvan-hizi` (Hayvan Hızı)                         |  32 | `×1.35`            |   Evet   | National Geographic / Biyoloji (2024) |
| Hayvanlar      | `hayvan-yasam-suresi` (Hayvan Yaşam Süresi)         |  32 | `×1.40`            |   Evet   | Zooloji Kaynakları (2024)             |
| Hayvanlar      | `kanat-acikligi` (Kuş Kanat Açıklığı)               |  28 | `×1.30`            |   Evet   | Ornitoloji Kaynakları (2024)          |
| Hayvanlar      | `gebelik-suresi` (Hayvan Gebelik Süresi)            |  34 | `×1.30`            |   Evet   | Veterinerlik / Zooloji (2024)         |
| Uzay & Bilim   | `gezegen-uydu-capi` (Gezegen ve Uydu Çapı)          |  33 | `×1.25`            |  Hayır   | NASA Planetary Fact Sheet (2024)      |
| Uzay & Bilim   | `element-atom-numarasi` (Element Atom Numarası)     |  45 | `×1.25`, `Δ≥3`     |  Hayır   | IUPAC Periyodik Tablo (2024)          |
| Uzay & Bilim   | `element-erime-noktasi` (Element Erime Noktası)     |  38 | `×1.25`            |  Hayır   | RSC / CRC Kimya El Kitabı (2024)      |
| Uzay & Bilim   | `yildiz-uzakligi` (Yıldızların Dünya’ya Uzaklığı)   |  30 | `×1.35`            |   Evet   | ESA Gaia / NASA (2024)                |
| Film & Dizi    | `film-yili` (Film Çıkış Yılı)                       |  42 | `Δ≥4 yıl`          |  Hayır   | IMDb / Vizyon Kayıtları (2024)        |
| Film & Dizi    | `film-suresi` (Film Süresi)                         |  36 | `×1.15`, `Δ≥18 dk` |  Hayır   | IMDb sinema sürümü (2024)             |
| Film & Dizi    | `gise-hasilati` (Film Gişe Hasılatı)                |  36 | `×1.25`            |   Evet   | Box Office Mojo enflasyonsuz (2024)   |
| Film & Dizi    | `imdb-puani` (IMDb Puanı)                           |  36 | `Δ≥0,4`            |   Evet   | IMDb (2024)                           |
| Film & Dizi    | `dizi-bolum-sayisi` (Dizi Bölüm Sayısı)             |  35 | `×1.25`            |  Hayır   | IMDb / Tamamlanan Diziler (2024)      |
| Film & Dizi    | `turk-dizi-film-yili` (Türk Film ve Dizi Yılı)      |  36 | `Δ≥4 yıl`          |  Hayır   | IMDb / Türk Sinema Arşivi (2024)      |
| Müzik          | `album-cikis-yili` (Albüm Çıkış Yılı)               |  36 | `Δ≥4 yıl`          |  Hayır   | Diskografi Kayıtları (2024)           |
| Müzik          | `sarki-suresi` (Şarkı Süresi)                       |  32 | `×1.25`            |  Hayır   | Orijinal Albüm Sürümleri (2024)       |
| Müzik          | `album-parca-sayisi` (Albüm Parça Sayısı)           |  30 | `×1.25`, `Δ≥2`     |  Hayır   | Standart Sürüm Diskografi (2024)      |
| Spor           | `olimpiyat-madalyasi` (Yaz Olimpiyat Madalyaları)   |  39 | `×1.25`            |  Hayır   | IOC Paris 2024 dahil (2024)           |
| Spor           | `futbolcu-dogum-yili` (Futbolcu Doğum Yılı)         |  41 | `Δ≥4 yıl`          |  Hayır   | FIFA / Transfermarkt (2024)           |
| Spor           | `basketbolcu-boyu` (Basketbolcu Boyu)               |  34 | `Δ≥6 cm`           |  Hayır   | NBA / FIBA Kayıtları (2024)           |
| Spor           | `lig-sampiyonluklari` (Kulüp Lig Şampiyonlukları)   |  33 | `×1.25`, `Δ≥3`     |  Hayır   | TFF / UEFA Arşivleri (2024)           |
| Tarih & Kültür | `tarihi-olay-yili` (Tarihî Olayların Yılı)          |  41 | `Δ≥5 yıl`          |  Hayır   | Tarih Ansiklopedileri (2024)          |
| Tarih & Kültür | `unlu-dogum-yili` (Tarihî Kişilerin Doğum Yılı)     |  42 | `Δ≥10 yıl`         |  Hayır   | Biyografi Ansiklopedileri (2024)      |
| Tarih & Kültür | `kitap-yayin-yili` (Kitap Yayın Yılı)               |  40 | `Δ≥5 yıl`          |  Hayır   | Edebiyat Kaynakları (2024)            |
| Tarih & Kültür | `video-oyunu-yili` (Video Oyunu Çıkış Yılı)         |  43 | `Δ≥3 yıl`          |  Hayır   | Yayıncı Kayıtları (2024)              |
| Yiyecek        | `yiyecek-kalorisi` (Yiyecek Kalorisi / 100 g)       |  41 | `×1.35`            |   Evet   | USDA FoodData Central (2024)          |
| Yiyecek        | `yiyecek-seker-orani` (Yiyecek Şeker Oranı / 100 g) |  32 | `×1.35`            |   Evet   | USDA FoodData Central (2024)          |
| Teknoloji      | `telefon-cikis-yili` (Telefon Çıkış Yılı)           |  34 | `Δ≥3 yıl`          |  Hayır   | Üretici Lansman Kayıtları (2024)      |
| Teknoloji      | `internet-kullanicisi` (Ülke İnternet Kullanıcısı)  |  32 | `×1.40`            |   Evet   | ITU / DataReportal (2024)             |

_(40 öğe hedefi altında kalan 28–39 öğeli kategorilerde yalnızca güvenilir biçimde doğrulanabilen öğeler tutuldu; şüpheli veya tahmini değer eklenmedi.)_

### 3. Bilinçli Olarak Çıkarılan / Eklenmeyen Kategoriler

- **Sosyal medya takipçisi, Spotify aylık dinleyici, sporcu maaşı, marka/piyasa değeri:** Canlı API olmadan hızla eskidikleri ve uydurma/güncel olmayan değer riski taşıdıkları için tamamen çıkarıldı.
- **Yalnızca Güneş'e uzaklık:** Sadece 8 gezegen + birkaç cüce gezegen ile 25 öğe sınırının altında kaldığından, yerine 33 gök cisimli `gezegen-uydu-capi` ve 30 yıldızlı `yildiz-uzakligi` eklendi.
- **Yalnızca Süper Lig şampiyonlukları:** Tarihte sadece 6 şampiyon kulüp olduğu için 25 öğe eşiğini karşılamıyor; Türk kulüpleri + Avrupa kulüpleri birlikte 33 öğelik `lig-sampiyonluklari` kategorisinde birleştirildi.
- **Ülke yaşam beklentisi:** Değerler 55–85 yıl dar bandında toplandığı için `minRatio ≥ 1.25` eşiğiyle yeterli geçerli çift üretmiyor; çıkarıldı.

### 4. Doğrulama ve Bundle Ölçümleri

- **`pnpm format:check`:** Geçti (0 hata).
- **`pnpm lint`:** Geçti (0 hata, 0 uyarı).
- **`pnpm typecheck`:** Geçti (`@parti/shared`, `@parti/server`, `@parti/web`).
- **`pnpm data:check`:** Geçti — `44 kategori | 1569 öğe (min 28, maks 45) | 24010 geçerli çift`, 0 hata (1 bilgi uyarısı: `basketbolcu-boyu` içinde 211 cm boyunda 6 oyuncu).
- **`pnpm test`:**
  - Server: **45/45 dosya, 177/177 test geçti** (`higherLowerEngine.test.ts` 9, `higherLowerGame.test.ts` 9, `allGamesAudit.test.ts` 32, `botAI.test.ts` 4 dahil).
  - Web: **3/3 dosya, 15/15 test geçti** (`HigherLowerSolo.test.tsx` 5 test + `axe-core` WCAG 0 ihlal).
- **`pnpm smoke`:** **31/31 oyun** başlangıç, public/private state, `higher-lower` hamle gönderimi ve lobiye dönüş testinden geçti.
- **`pnpm build` (Next.js 15.5.29 — 53/53 statik sayfa):**
  - `/` → `6.98 kB` (`First Load JS: 177 kB`) — kategori öğe dizisi **0 eşleşme**.
  - `/yuksek-dusuk` → `4.1 kB` (`First Load JS: 138 kB`) — kategori öğe dizisi **0 eşleşme**.
  - `/yuksek-dusuk/[kategori]` (`● SSG`, 45 statik rota) → `7.51 kB` (`First Load JS: 142 kB`) — kategori öğe dizisi **0 eşleşme** (yalnız tıklanan kategori chunk'ı çalışma anında çekilir).

### 5. Bilinen Riskler ve Elle Kontrol Adımları

- **Risk — Yıllık Veri Eskimesi:** Nüfus, kişi başı GSYH, gişe hasılatı, IMDb puanı, kulüp lig şampiyonlukları ve internet kullanıcı sayısı yıldan yıla değişir. `minRatio` 1.25–1.40 tamponu küçük değişimlerin cevabı tersine çevirmesini önler; her yıl başında `asOf: 2024` kategorilerinin gözden geçirilmesi önerilir.
- **Elle Kontrol Listesi:**
  1. `pnpm dev` sonrası `/yuksek-dusuk` ve birkaç `/yuksek-dusuk/[kategori]` sayfasında tarayıcı Network sekmesinden yalnızca ilgili kategori chunk'ının (~4 KB) indirildiğini, `↑`/`↓` kısayollarını, mobil dikey görünümü ve `Paylaş` akışını test et.
  2. Lobide `Yüksek mi Düşük mü?` oyununu seçip kategori açılır listesini, can/tur ayarlarını ve 2–4 oyuncu (veya bot) ile çok oyunculu can/eleme akışını doğrula.
  3. Canlıya alındıktan sonra `/yuksek-dusuk` üzerinde mobil Lighthouse çalıştırıp Performance/Accessibility/SEO skorlarını teyit et ve `feat/higher-lower` dalını `main`'e merge et.
