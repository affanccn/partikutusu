# Canlıya Alma Rehberi (`DEPLOY.md`)

PartiKutusu iki ayrı parçadan oluşur:

- **Oyun Sunucusu (`apps/server`)**: Node.js + Socket.io. Kalıcı WebSocket bağlantıları ve bellek içi oda state'i için **Render** (veya Railway / Fly.io) üzerinde Docker konteyneri olarak çalışır.
- **Web Arayüzü (`apps/web`)**: Next.js (App Router). **Vercel** üzerinde barındırılır ve tarayıcıdan doğrudan oyun sunucusunun `https://` (`wss://`) adresine bağlanır.

> **ÖNEMLİ — Tek Instance Kısıtı:** Odalar ve aktif oyun state'i yalnızca sunucu RAM'inde (`Map`) tutulur (veritabanı ve Redis adapter yoktur). Bu nedenle `apps/server` mutlaka **tek instance (`1` adet)** çalıştırılmalıdır. Sunucu yeniden başlatıldığında veya yeni bir deploy yapıldığında açık odalar kapanır; oyunculara web ekranında _"Sunucu yenilendi, oda kapandı. Yeni oda kurun."_ mesajı gösterilir.

---

## Önkoşullar

- GitHub hesabı ve kodun yüklü olduğu bir depo
- Render (veya alternatif olarak Railway / Fly.io) hesabı
- Vercel hesabı
- Yerel bilgisayarda Node.js 20+ (önerilen: 22) ve `pnpm` (`12.29.0`)

---

## Adım 1: Kodu GitHub'a İt

Tüm değişikliklerin commit edildiğinden ve GitHub deponuza gönderildiğinden emin olun (`main` dalına `git push`).

---

## Adım 2: Oyun Sunucusunu Render'da Kur

Depo kökündeki [`render.yaml`](./render.yaml) ve [`apps/server/Dockerfile`](./apps/server/Dockerfile) dosyaları Render için hazırdır.

### Seçenek A — Render Blueprint (Önerilen)

1. Render panelinde **New → Blueprint** seçeneğini açın ve GitHub deponuzu seçin.
2. Render otomatik olarak `render.yaml` içindeki `parti-kutusu-server` servisini (Bölge: **Frankfurt**, Runtime: **Docker**, Instance: **1**, Health Check: `/health`) algılayacaktır.
3. İlk kurulumda `ALLOWED_ORIGINS` değeri sorulacaktır. Şimdilik geçici bir yer tutucu (ör. `https://gecici-placeholder.vercel.app`) girin ve servisi oluşturun. (Vercel URL'si çıktıktan sonra Adım 5'te güncelleyeceksiniz.)

### Seçenek B — Manuel Docker Web Servisi

1. Render panelinde **New → Web Service** seçin, deponuzu bağlayın.
2. **Language / Runtime:** `Docker`
3. **Region:** `Frankfurt (EU Central)`
4. **Dockerfile Path:** `./apps/server/Dockerfile`
5. **Docker Build Context Directory:** `.` (depo kökü)
6. **Health Check Path:** `/health`
7. **Instances:** `1` (kesinlikle ölçeklemeyin)
8. **Environment Variables** bölümüne aşağıdaki tabloyu girin:

| Değişken                       | Değer / Açıklama                                            | Zorunlu mu? |
| ------------------------------ | ----------------------------------------------------------- | ----------- |
| `NODE_ENV`                     | `production`                                                | Evet        |
| `PORT`                         | `4000`                                                      | Evet        |
| `HOST`                         | `0.0.0.0`                                                   | Evet        |
| `ALLOWED_ORIGINS`              | Vercel adresi (`https://proje.vercel.app`, joker `*` YASAK) | Evet        |
| `TRUST_PROXY_HOPS`             | `1` (Render proxy'si arkasında gerçek IP için)              | Evet        |
| `ALLOW_VERCEL_PREVIEWS`        | `false` (`true` yapılırsa `VERCEL_PROJECT_PREFIX` gerekir)  | Hayır       |
| `VERCEL_PROJECT_PREFIX`        | Örn. `parti-kutusu` (`ALLOW_VERCEL_PREVIEWS=true` ise)      | Hayır       |
| `RECONNECT_GRACE_MS`           | `60000`                                                     | Hayır       |
| `EMPTY_ROOM_TTL_MS`            | `300000`                                                    | Hayır       |
| `SOCKET_PING_INTERVAL_MS`      | `25000`                                                     | Hayır       |
| `SOCKET_PING_TIMEOUT_MS`       | `30000`                                                     | Hayır       |
| `SOCKET_MAX_HTTP_BUFFER_BYTES` | `524288`                                                    | Hayır       |
| `MAX_ROOMS`                    | `2000`                                                      | Hayır       |
| `MAX_TOTAL_PLAYERS`            | `10000`                                                     | Hayır       |
| `MAX_CONNECTIONS_PER_IP`       | `20`                                                        | Hayır       |
| `IP_ROOM_CREATE_MAX`           | `10`                                                        | Hayır       |
| `IP_ROOM_CREATE_WINDOW_MS`     | `600000`                                                    | Hayır       |
| `IP_FAILED_JOIN_MAX`           | `30`                                                        | Hayır       |
| `IP_FAILED_JOIN_WINDOW_MS`     | `60000`                                                     | Hayır       |

---

## Adım 3: Sunucu URL'sini Al ve `/health` Doğrula

1. Render deploy tamamlandığında servisin üst kısmındaki `https://<servis-adiniz>.onrender.com` adresini kopyalayın.
2. Tarayıcıdan `https://<servis-adiniz>.onrender.com/health` adresine gidin.
3. Şuna benzer bir JSON yanıtı görmelisiniz:
   ```json
   {
     "status": "ok",
     "uptimeSec": 12,
     "roomCount": 0,
     "playerCount": 0,
     "version": "0.1.0"
   }
   ```

---

## Adım 4: Web İstemcisini Vercel'de Kur

[`apps/web/vercel.json`](./apps/web/vercel.json) dosyası monorepo derlemesini otomatik yapılandırır.

1. Vercel panelinde **Add New → Project** deyin ve aynı GitHub deposunu seçin.
2. **Root Directory** ayarını **`apps/web`** olarak değiştirin.
3. **Framework Preset:** `Next.js`
4. `vercel.json` içindeki komutlar otomatik okunur; panelden override etmeniz gerekirse:
   - **Install Command:** `cd ../.. && pnpm install --frozen-lockfile`
   - **Build Command:** `cd ../.. && pnpm --filter @parti/shared build && pnpm --filter @parti/web build`
5. **Environment Variables** altına ekleyin:
   - `NEXT_PUBLIC_SERVER_URL` = `https://<servis-adiniz>.onrender.com` (sonunda `/` olmadan)
6. **Deploy** butonuna basın ve oluşan `https://<proje-adiniz>.vercel.app` URL'sini kopyalayın.

---

## Adım 5: Tavuk–Yumurta Sırası — `ALLOWED_ORIGINS` Güncellemesi

Web ve sunucu birbirinin URL'sine ihtiyaç duyar:

- Önce sunucu URL'si alındı (Adım 3) ve Vercel'de `NEXT_PUBLIC_SERVER_URL` içine yazıldı (Adım 4).
- Şimdi Render paneline geri dönün → **Environment** → `ALLOWED_ORIGINS` değerini Vercel'den aldığınız **tam adres** ile güncelleyin (örn. `https://parti-kutusu.vercel.app`, sonunda `/` olmadan, birden fazla varsa virgülle ayırın).
- Preview deployment'lara da izin vermek isterseniz `ALLOW_VERCEL_PREVIEWS=true` ve `VERCEL_PROJECT_PREFIX=<proje-adi>` ekleyin.
- Render değişiklik sonrası sunucuyu otomatik yeniden başlatacaktır (`Save Changes`).

---

## Adım 6: Duman Testi (`pnpm smoke`) Çalıştır

Yerel bilgisayarınızda canlı sunucuyu test etmek için depo kökünde şu komutu çalıştırın:

```bash
pnpm smoke https://<servis-adiniz>.onrender.com
```

Bu komut:

1. `/health` ucunu doğrular,
2. İki sanal oyuncuyla oda kurup katılır,
3. `secret-counter` oyununu başlatıp gizli state dağıtımını doğrular,
4. 20 kez gidiş-dönüş ack gecikmesini (ortalama / p95 / maks ms) ölçüp temiz bir şekilde odadan ayrılır.

Komut `0` çıkış kodu ve `[smoke] Duman testi başarıyla tamamlandı.` ile bitmelidir.

---

## Adım 7: Telefondan Gerçek Test Kontrol Listesi

- [ ] İki farklı telefondan (veya biri mobil veri, biri Wi-Fi) `https://<proje-adiniz>.vercel.app` adresini açın.
- [ ] Sunucu uyuyorsa ilk ekranda **"Sunucu uyanıyor, 30-60 saniye sürebilir…"** uyarısının ardından rozetin **"Bağlı"** yeşiline döndüğünü görün.
- [ ] Bir telefondan **"Oda Kur"**, diğerinden 4 haneli kod veya davet linkiyle **"Odaya Katıl"** yapın.
- [ ] Oyun sırasında bir telefonun ekranını 10 saniye kilitleyip geri açın; otomatik yeniden bağlanıp oyuna devam ettiğini doğrulayın.
- [ ] Çizim Telefonu veya Çiz & Tahmin Et oyununda parmakla çizimde sayfanın aşağı/yukarı kaymadığını doğrulayın.

---

## Sorun Giderme

| Belirti                                                                                | Olası Neden                                                          | Çözüm                                                                                                                                          |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Tarayıcı konsolunda `CORS error` / bağlantı açılmıyor                                  | `ALLOWED_ORIGINS` eksik, sonda `/` var veya eski placeholder duruyor | Render'da `ALLOWED_ORIGINS` değerini `https://tam-alan-adi.vercel.app` (sonda `/` olmadan) olarak güncelleyin ve yeniden deploy edin.          |
| Sayfada `Mixed Content` veya açılışta `https://` uyarısı                               | Vercel'de `NEXT_PUBLIC_SERVER_URL` `http://` ile verilmiş            | Vercel Environment Variables içinden `https://` ile değiştirip Vercel'i **Redeploy** edin (`NEXT_PUBLIC_*` değişkenleri build anında gömülür). |
| İlk açılışta 30–60 sn bekletiyor / **"Sunucu uyanıyor"** çıkıyor                       | Ücretsiz plan uyku modundan kalkıyor (soğuk başlatma)                | Normaldir; `ConnectionBadge` yeşil **"Bağlı"** olana kadar bekleyin veya **"Tekrar Dene"** butonuna basın.                                     |
| Oyundayken herkesin odası bir anda kayboldu ve _"Sunucu yenilendi, oda kapandı"_ çıktı | Sunucu yeniden başlatıldı, uyku moduna geçti veya yeni deploy atıldı | Odalar bellek içinde tutulur; yeniden başlatmada silinir. Ana ekrandan yeni oda kurun.                                                         |
| WebSocket bağlanamıyor (sürekli `polling` veya kopuyor)                                | Yanlış URL veya ağ kısıtı                                            | `NEXT_PUBLIC_SERVER_URL` sonunda `/` olmadığını kontrol edin ve `pnpm smoke <url>` ile test edin.                                              |

---

## Alternatif Host Notları (Railway & Fly.io)

Aynı [`apps/server/Dockerfile`](./apps/server/Dockerfile) doğrudan Railway ve Fly.io'da da çalışır:

- **Railway:** New Project → Deploy from GitHub → Settings içinde Root Directory `/` bırakın, **Dockerfile Path** olarak `apps/server/Dockerfile` gösterin, `NODE_ENV=production`, `ALLOWED_ORIGINS`, `TRUST_PROXY_HOPS=1` ekleyin ve **Replica sayısını `1`** tutun.
- **Fly.io:** `fly launch --dockerfile apps/server/Dockerfile --no-deploy` ile `fly.toml` oluşturun, `internal_port = 4000`, `[http_service]` health check `/health`, env değişkenlerini (`fly secrets set ALLOWED_ORIGINS=...`) tanımlayın ve `fly scale count 1` ile tek makinede çalıştırın.

> **Ücretsiz Plan Davranışı Hakkında:** Ücretsiz barındırma planlarında uyku modu süreleri, soğuk başlatma gecikmesi ve aylık kullanım limitleri sağlayıcıdan sağlayıcıya ve zaman içinde değişmektedir. Deploy öncesi güncel plan koşullarını Render / Railway / Fly.io / Vercel fiyatlandırma sayfalarından kontrol edin.

---

## Uyku Modunu Azaltma (Harici Ping) ve Kısıtları

Ücretsiz planların belirli bir hareketsizlik sonrasında sunucuyu uyku moduna almasını azaltmak için harici bir izleme aracıyla (ör. UptimeRobot vb.) periyodik olarak `GET https://<servis-adiniz>.onrender.com/health` isteği gönderilebilir.

- **Kısıtlar:** Birçok ücretsiz planda aylık toplam aktif çalışma saati kotası bulunur; 7/24 ping atmak bu kotayı ay bitmeden tüketebilir. Ayrıca bazı sağlayıcılar plan kuralları gereği yeniden başlatma veya bakım kesintisi uygulayabilir — bellek içi odalar o anda sıfırlanır.

---

## Özel Alan Adı Notu

Kendi alan adınızı (ör. `oyun.alanadiniz.com` ve `api.alanadiniz.com`) bağlamak isterseniz, Vercel ve Render panellerinden alan adlarını ekleyip DNS kayıtlarını yönlendirdikten sonra Vercel'de `NEXT_PUBLIC_SERVER_URL` ve Render'da `ALLOWED_ORIGINS` değerlerini yeni `https://` alan adlarınızla güncellenmiş şekilde yeniden deploy etmeniz yeterlidir (bu repo içinde özel alan adı yapılandırması kapsam dışıdır).
