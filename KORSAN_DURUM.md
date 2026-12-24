# Korsan Adaları (`pirate-islands`) — Durum Takibi

## Biten İşler
- **Aşama 1 (Varlık Atlası + Ada Fazı + Temel İskelet)** — Commit `666250b`
  - Ham varlık paketleri `asset-packs/` altına taşındı ve `.gitignore` içine eklendi.
  - 38 adet 64x64 görsel tek atlasa (`pirate-islands-atlas.png` / `.json`) paketlendi.
  - Süre modları (10/20/30 dk, 5 dk yok, localde 2 dk test), Ada ekonomisi, Ada Canvas/UI, katalog kartı, rehber ve üretim env gizliliği (`ENABLE_PIRATE_ISLANDS`, `NEXT_PUBLIC_ENABLE_PIRATE_ISLANDS`) eklendi.
- **Aşama 2 (Tersane Fazı)**
  - Sunucu: `SELECT_HULL` (Hızlı/Dengeli/Ağır, iade ve fazla yuva kırpma), `EQUIP_MODULE` / `UNEQUIP_MODULE` (Top, Havan, Zırh, Yelken, Tayfa), `SPY_OPPONENT` (altınla gözetleme, `publicState` içinde `hullId` maskeli gizlilik).
  - İstemci: `PirateIslandsView.tsx` Tersane UI (Gövde, Yuvalar & Canlı İstatistik, Gözetleme Spyglass).
  - Bot AI: `ISLAND` ve `SHIPYARD` bot kararları (insanları erken atlamadan).
  - Doğrulama: `pirateIslandsGame.test.ts` (5/5), `MobileAudit.test.ts` (6/6) ve `pnpm typecheck` geçti.

## Kalan İşler
- **Aşama 3**: Deniz savaşı (≤3 dk, dokunarak yönlendirme, otomatik yan toplar, seçmeli havan, ada/kaya siperleri, arkadan x1.6 hasar, izleyici modu, son gemi / can oranı kazanma, 60 FPS efektler), bot Savaş AI, yeniden bağlanma, sonuç ekranı, `pnpm test`, `pnpm lint`, `pnpm build`.
