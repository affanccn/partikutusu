# Korsan Adaları (`pirate-islands`) — Durum Takibi

## Biten İşler
- **Aşama 1 (Varlık Atlası + Ada Fazı + Temel İskelet)**
  - Ham varlık paketleri `asset-packs/` altına taşındı ve `.gitignore` içine eklendi.
  - `scripts/packPirateIslandsAtlas.mjs` ile 38 adet 64x64 görsel tek atlasa (`pirate-islands-atlas.png` / `.json`) paketlendi.
  - `packages/shared/src/pirateIslandsGame.ts` ile süre modları (10/20/30 dk, 5 dk yok, localde 2 dk test), 6 ada binası, işçi, sefer, pazar, gövde/modül ve savaş şemaları eklendi.
  - `apps/server/src/games/pirateIslandsGame.ts` ile Ada ekonomisi, üretim env gizliliği (`ENABLE_PIRATE_ISLANDS`), bot Ada hamleleri ve 40 oyun denetim testleri kuruldu.
  - `PirateIslandsCanvas.tsx` (dalga, sallanan palmiye, iskelede sallanan gemi, bina sıçraması, duman) ve `PirateIslandsView.tsx` (Ada yönetimi + yatay ekran uyarısı), katalog kartı (`NEXT_PUBLIC_ENABLE_PIRATE_ISLANDS`) ve kısa rehber eklendi.
  - Doğrulama: `pirateIslandsGame.test.ts`, `allGamesAudit.test.ts`, `botAI.test.ts`, `PirateIslandsAtlas.test.ts`, `MobileAudit.test.ts` ve `pnpm typecheck` geçti.

## Kalan İşler
- **Aşama 2**: Tersane fazı (`SELECT_HULL`, `EQUIP_MODULE`, `UNEQUIP_MODULE`, `SPY_OPPONENT`), Tersane UI + canlı gemi önizlemesi ve Tersane testleri.
- **Aşama 3**: Deniz savaşı (≤3 dk, dokunarak yönlendirme, otomatik yan toplar, seçmeli havan, ada/kaya siperleri, arkadan x1.6 hasar, izleyici modu, son gemi / can oranı kazanma, 60 FPS efektler), botların Tersane+Savaş AI'sı, yeniden bağlanma/sonuç ekranı testleri, `pnpm test`, `pnpm lint`, `pnpm build`.
