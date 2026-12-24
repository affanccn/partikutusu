# Korsan Adaları (`pirate-islands`) — Durum Takibi

## Biten İşler

- **Aşama 1 (Varlık Atlası + Ada Fazı + Temel İskelet)** — Commit `666250b`
  - Ham varlık paketleri `asset-packs/` altına taşındı, `.gitignore` içine eklendi ve 38 adet 64x64 kare tek atlasa (`pirate-islands-atlas.png` / `.json`) paketlendi.
  - 10 / 20 / 30 dk modları (5 dk yok, localde 2 dk test), 6 ada binası (3/4/5 seviye ölçekli), işçi, sefer, pazar, katalog kartı, rehber ve üretim env gizliliği (`ENABLE_PIRATE_ISLANDS`, `NEXT_PUBLIC_ENABLE_PIRATE_ISLANDS`) eklendi.
- **Aşama 2 (Tersane Fazı)** — Commit `2b6867c`
  - 3 gemi gövdesi (`fast`, `balanced`, `heavy`), sınırlı yuvaya 5 modül (`cannon`, `mortar`, `armor`, `sail`, `crew`), altınla rakip gözetleme (`SPY_OPPONENT` + `publicState` maskesi) ve Tersane UI/Bot AI eklendi.
- **Aşama 3 (Deniz Savaşı + Botlar + Yeniden Bağlanma + Final)**
  - En fazla 3 dk süren sunucu otoriteli deniz savaşı: dokunarak yönlendirme (`STEER_SHIP`/`STOP_SHIP`), otomatik yan toplar, seçmeli hedefli havan (`FIRE_MORTAR`), ada/kaya siperleri, arkadan vuruşta `x1.6` hasar, elenince izleyici modu, son gemi veya süre dolunca can oranı (`hp/maxHp`) ile kazanma.
  - 60 FPS Canvas hareket hissi: dalga, yalpa/sallanma, geri tepme, barut/hasar dumanı, gülle/havan yayı, dümen suyu ve arkadan vuruş uçan yazısı.
  - Bot Savaş AI, yeniden bağlanma, sonuç tablosu ve kısa rehber eklendi; `pnpm test`, `pnpm typecheck`, `pnpm lint` ve `pnpm build` geçti.

- **Canlıya Açma**: `ENABLE_PIRATE_ISLANDS` ve `NEXT_PUBLIC_ENABLE_PIRATE_ISLANDS` üretimde de varsayılan açık (`true`), yalnızca `false` verilirse gizlenir; `origin/main` dalına push edildi.

## Kalan İşler

- Yok — Tüm aşamalar tamamlandı.
