# Korsan Adaları (`pirate-islands`) — Durum Takibi

## Biten İşler

- **Aşama 1–3**: Varlık atlası (38 kare), Ada (10/20/30 dk + local 2 dk), Tersane (3 gövde, 5 modül, altınla gözetleme), Deniz Savaşı (≤3 dk, dokun-yönlendir, otomatik yan toplar, seçmeli havan, ada/kaya siperleri, arkadan x1.6 hasar, izleyici modu, son gemi / can oranı kazanma) ve canlıda varsayılan açık ayar tamamlandı.
- **Görsel & Oynanış Yenilemesi**:
  - Sayaç hatası (`29968:15`) düzeltildi ve test eklendi (`computePiratePhaseEndsAt` + `formatClock`).
  - Düz daire/CSS ada kaldırılıp gerçek **Phaser 3** sahnesi (Tiny Swords çimen/kıyı/su/köpük/ağaç/kaya/bulut + 2.5x–3.6x gölgeli korsan binaları ve gemileri) kuruldu; "Nasıl Oynanır" oyun sırasında gizlendi, yatay telefonda tam ekran harita + ince üst çubuk + alttan açılan paneller eklendi.
  - 4 boş arsa / 5 bina tipi, binaya dokunarak işçi atama & yükseltme, güvenli/riskli küçük tekne seferleri, al-sata göre değişen dinamik pazar fiyatı, 2–3 dk'da bir ada olayları (fırtına, tüccar gemisi, hazine haritası), Tersanede gemi üstünde beliren donanımlar + anlık istatistik çubukları ve Savaşta daralan güvenli alan eklendi.
  - `844x390` yatay ekranda Ada, Tersane ve Savaş ekran görüntüleri Playwright ile alınıp kontrol edildi ve bulunan hizalama/görünüm aksaklıkları düzeltildi.

## Kalan İşler

- Yok — Tüm işler tamamlandı ve `origin/main` dalına gönderildi.
