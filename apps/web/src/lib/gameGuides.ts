import {
  BACKROOMS_GAME_ID,
  BLUFF_GAME_ID,
  BOMB_GAME_ID,
  CLOSEST_GAME_ID,
  DELAY_GAME_ID,
  DIAL_GAME_ID,
  DRAW_GAME_ID,
  EMOJI_GUESS_GAME_ID,
  EYEBALL_GAME_ID,
  FAUCET_GAME_ID,
  FLAG_CAPITAL_GAME_ID,
  HERD_GAME_ID,
  HIGHER_LOWER_GAME_ID,
  KINGDOM_WAR_GAME_ID,
  MAFIA_GAME_ID,
  MANGALA_GAME_ID,
  NAME_CITY_GAME_ID,
  OKEY101_GAME_ID,
  ONE_CARD_GAME_ID,
  ONE_CLUE_GAME_ID,
  ONE_TWO_GAME_ID,
  PIRATE_ISLANDS_GAME_ID,
  PISTI_GAME_ID,
  SECRET_COUNTER_GAME_ID,
  SKY_DROP_GAME_ID,
  SORT_GAME_ID,
  SPOONERISM_GAME_ID,
  SPY_GAME_ID,
  STORY_CHAIN_GAME_ID,
  TELEPHONE_GAME_ID,
  THIS_OR_THAT_GAME_ID,
  TIMING_GAME_ID,
  TURKISH_CHECKERS_GAME_ID,
  TWO_TRUTHS_GAME_ID,
  WATER_FIGHT_GAME_ID,
  WHERE_IS_GAME_ID,
  WHO_AM_I_GAME_ID,
  WHO_MOST_GAME_ID,
  WHO_SAID_GAME_ID,
  WORD_CHAIN_GAME_ID,
} from '@parti/shared';

export type GuideAnimationKind =
  | 'map-pin'
  | 'parabola'
  | 'forehead-card'
  | 'draw-strokes'
  | 'telephone-chain'
  | 'spy-radar'
  | 'bluff-cards'
  | 'word-chain'
  | 'mafia-moon'
  | 'herd-vote'
  | 'dial-needle'
  | 'sort-bars'
  | 'bomb-tick'
  | 'timing-stop'
  | 'faucet-fill'
  | 'water-grid'
  | 'card-match'
  | 'story-book'
  | 'emoji-clue'
  | 'bullseye'
  | 'swap-tiles'
  | 'delay-shift'
  | 'counter-vault'
  | 'hex-drop'
  | 'kingdom-scene'
  | 'pirate-islands';

export interface GameHowToPlayGuide {
  id: string;
  summary: string;
  steps: readonly [string, string, string];
  winTip: string;
  animationKind: GuideAnimationKind;
}

export const GAME_GUIDES: Record<string, GameHowToPlayGuide> = {
  [DRAW_GAME_ID]: {
    id: DRAW_GAME_ID,
    summary: 'Sırası gelen kelimeyi çizer, diğerleri canlı akışı izleyerek tahmin yazar.',
    steps: [
      'Çizen oyuncu 3 kelimeden birini seçip tuvalde çizer.',
      'Tahminciler sürenin 1/3 ve 2/3’ünde açılan harf ipuçlarıyla cevabı yazar.',
      'İlk bilen en yüksek sıra bonusunu alır; bilen herkes çizene de puan kazandırır.',
    ],
    winTip: 'Hızlı bil + ilk 3’te yer al = ekstra bonus!',
    animationKind: 'draw-strokes',
  },
  [TELEPHONE_GAME_ID]: {
    id: TELEPHONE_GAME_ID,
    summary: 'Cümleler çizime, çizimler tahmine dönüşerek elden ele dolaşır.',
    steps: [
      'İlk adımda herkes komik bir başlangıç cümlesi yazar.',
      'Bir sonraki kişi cümleyi çizer, ondan sonraki sadece çizimi görüp tahmin eder.',
      'Finalde tüm zincirler kahkaha eşliğinde baştan sona açılır.',
    ],
    winTip: 'Puan baskısı yok; amaç en absürt dönüşümü izlemek!',
    animationKind: 'telephone-chain',
  },
  [SPY_GAME_ID]: {
    id: SPY_GAME_ID,
    summary: 'Herkes aynı mekanı görür, sadece aranızdaki Ajan mekanı bilmez.',
    steps: [
      'Kartına basılı tutarak mekanı veya ajan olup olmadığını gizlice gör.',
      'Sırayla birbirinize mekânla ilgili kısa sorular sorun; ajan renk vermemeye çalışsın.',
      'Oylamayla ajanı yakalayın; ajan mekânı doğru tahmin ederse yine kazanabilir!',
    ],
    winTip: 'Çok açık soru sorma, yoksa ajana kopya verirsin.',
    animationKind: 'spy-radar',
  },
  [BLUFF_GAME_ID]: {
    id: BLUFF_GAME_ID,
    summary: 'Az bilinen gerçeklere gerçekçi yalanlar uydurup herkesi kandır.',
    steps: [
      'Boşluklu soruya gerçek cevaba benzeyen inandırıcı bir yalan yaz.',
      'Tüm yalanlar ve gerçek cevap karışır; kendi yalanın dışından doğruyu seç.',
      'Doğruyu seçen +2, yalanıyla birini kandıran her kişi için +1 puan alır.',
    ],
    winTip: 'Soru üslubuna uygun, kısa ve makul yalanlar daha çok oy toplar.',
    animationKind: 'bluff-cards',
  },
  [WORD_CHAIN_GAME_ID]: {
    id: WORD_CHAIN_GAME_ID,
    summary: 'Önceki kelimenin son harfiyle başlayan yeni kelimeyi süre dolmadan yaz.',
    steps: [
      'Sıra sendeyken vurgulanan harfle başlayan tek kelimelik bir Türkçe kelime gönder.',
      '"ğ" ile biten kelimede bir önceki harf geçerli olur; tekrar kelime yazan elenir.',
      'Şüpheli bir kelimeye sonraki hamle gelmeden itiraz oylaması başlatılabilir.',
    ],
    winTip: 'Sonu zor harflerle biten kelimeler rakipleri terletir.',
    animationKind: 'word-chain',
  },
  [MAFIA_GAME_ID]: {
    id: MAFIA_GAME_ID,
    summary: 'Gece gizli roller çalışır, gündüz kasaba toplanıp şüphelileri oylar.',
    steps: [
      'Gece Mafya kurban seçer, Doktor birini korur, Dedektif birini araştırır.',
      'Sabah gece sonucu açıklanır; ardından kasaba tartışır ve oylamaya geçer.',
      'Tüm mafyalar elenirse Kasaba, mafya çoğunluğu sağlarsa Mafya kazanır.',
    ],
    winTip: 'Doktor aynı kişiyi üst üste iki gece koruyamaz.',
    animationKind: 'mafia-moon',
  },
  [WHERE_IS_GAME_ID]: {
    id: WHERE_IS_GAME_ID,
    summary: 'Verilen Türkiye noktasını haritada tahmin et, gerçek konuma en yakın ol.',
    steps: [
      'Ekranda beliren şehir, doğal güzellik veya tarihi yapıyı haritada işaretle.',
      'İğneni kilitle; herkes kilitleyince veya süre dolunca tüm tahminler açılır.',
      'Mesafeye göre puan alırsın; hedefe en yakın iğne +100 bonus kapar!',
    ],
    winTip: 'İstanbul, Ankara, İzmir ve Antalya referans noktalarından kerteriz al.',
    animationKind: 'map-pin',
  },
  [EYEBALL_GAME_ID]: {
    id: EYEBALL_GAME_ID,
    summary: 'Cetvel ve gönye olmadan göz kararı açı, orta nokta, daire ve düşüş noktası bul.',
    steps: [
      'Her tur 5 farklı görsel algı görevinden biri gelir (açı, orta nokta, daire, sayım, top).',
      'Nokta sayma turunda noktalar 5 sn sonra gizlenir; iyi odaklan.',
      'Gerçeğe ne kadar yaklaşırsan 1000 üzerinden o kadar yüksek puan alırsın.',
    ],
    winTip: 'Parmağını/fareni sürükleyip en emin olduğun anda "Kilitle"ye bas.',
    animationKind: 'parabola',
  },
  [WHO_AM_I_GAME_ID]: {
    id: WHO_AM_I_GAME_ID,
    summary: 'Alnındaki gizli karakteri sadece sen görmezsin; sorarak kendini bul!',
    steps: [
      'Diğer herkesin kartını görürsün ama kendi kartının sadece kategorisini bilirsin.',
      'Sıra sendeyken sesli "Evet / Hayır" soruları sor ve cevaba göre tahmin yaz.',
      'İlk bulanlar en yüksek puanı alır; host sözlü doğru tahminleri onaylayabilir.',
    ],
    winTip: 'Önce geniş kategori ("Canlı mıyım?", "Türk müyüm?") sorularıyla daralt.',
    animationKind: 'forehead-card',
  },
  [HERD_GAME_ID]: {
    id: HERD_GAME_ID,
    summary: 'Aynı şıkkı seçen sürü puan alır; tek başına kalan kara koyun sıfır çeker.',
    steps: [
      'Şıklı soru geldiğinde grubun çoğunun seçeceğini düşündüğün şıkka dokun.',
      'Tüm oylar aynı anda açılır ve herkesin seçimi görünür.',
      'En kalabalık gruba katılanlar +1 alır; tek kalan veya azınlık puan alamaz.',
    ],
    winTip: 'Kendi favorini değil, masadakilerin ortak kararını tahmin et.',
    animationKind: 'herd-vote',
  },
  [DIAL_GAME_ID]: {
    id: DIAL_GAME_ID,
    summary: 'İki zıt uç arasındaki gizli noktayı tek kelimeyle tarif et.',
    steps: [
      'Anlatıcı 0–100 arasındaki gizli hedefi görüp tek kelimelik ipucu yazar.',
      'Diğerleri ipucuna bakıp ibreyi doğru noktaya kaydırarak kilitler.',
      'Hedefe yakınlığa göre 1–4 puan verilir; anlatıcı ortalama puanın yarısını alır.',
    ],
    winTip: 'Ne çok uçta ne de fazla muğlak bir kelime seç.',
    animationKind: 'dial-needle',
  },
  [TWO_TRUTHS_GAME_ID]: {
    id: TWO_TRUTHS_GAME_ID,
    summary: 'Kendin hakkında 2 gerçek 1 yalan yaz; yalanı bul veya rakipleri kandır.',
    steps: [
      'Kendinle ilgili 3 cümle yaz ve hangisinin yalan olduğunu işaretle.',
      'Sırayla herkesin üçlüsü karışık açılır, diğerleri yalanı bulmaya çalışır.',
      'Yalanı bulan +2 puan, yalanıyla kandırdığı her kişi için +1 puan kazanır.',
    ],
    winTip: 'Gerçekleri biraz şaşırtıcı yazarsan yalanın daha kolay saklanır.',
    animationKind: 'bluff-cards',
  },
  [WHO_SAID_GAME_ID]: {
    id: WHO_SAID_GAME_ID,
    summary: 'Sorulara cevap yaz, açılan anonim cevapları arkadaşlarınla eşleştir.',
    steps: [
      'Soruya kendi karakterini belli etmeden (veya bilerek) kısa cevap yaz.',
      'Açılan tüm cevapları doğru yazarlarla eşleştir (kendin hariç).',
      'Her doğru eşleştirme +1, yazarın doğru bilinmesi de yazara +1 kazandırır.',
    ],
    winTip: 'Arkadaşlarının kelime alışkanlıklarına dikkat et.',
    animationKind: 'bluff-cards',
  },
  [CLOSEST_GAME_ID]: {
    id: CLOSEST_GAME_ID,
    summary: 'Sayısal soruya tahmin yaz, ardından doğruya en yakın gördüğüne oy ver.',
    steps: [
      'Sorulan sayısal bilgiye en yakın tahminini yaz.',
      'Tahminler küçükten büyüğe sıralanır; herkes en yakın bulduğu sayıyı oylar.',
      'Gerçeğe en yakın tahmin +3, o tahmini oylayanlar +2 puan alır.',
    ],
    winTip: 'Tahminine güveniyorsan kendi sayına da oy verebilirsin!',
    animationKind: 'bullseye',
  },
  [SORT_GAME_ID]: {
    id: SORT_GAME_ID,
    summary: '5 öğeyi istenen ölçüte göre küçükten büyüğe ya da eskiden yeniye diz.',
    steps: [
      'Kartları oklarla veya sürükleyerek en üstteki 1. sıradan en alta doğru sırala.',
      'Hazır olduğunda sıranı kilitle; diğerlerinin kilitlemesi senin ekranını bozmaz.',
      'Doğru yer +1, doğru yan yana ikili +1, kusursuz sıra ekstra +3 bonus verir!',
    ],
    winTip: 'Tam sıradan emin değilsen bile ikili komşulukları doğru kur.',
    animationKind: 'sort-bars',
  },
  [DELAY_GAME_ID]: {
    id: DELAY_GAME_ID,
    summary: 'Ekrandaki soruyu değil, her zaman bir önceki sorunun cevabını yaz!',
    steps: [
      'İlk soruda cevap yazmazsın; sadece soruyu aklında tutup geçersin.',
      '2. sorudan itibaren her ekranda bir önceki sorunun cevabını yazıp gönder.',
      'Süre bitene kadar kaç doğru cevap verirsen o kadar puan kazanırsın.',
    ],
    winTip: 'Yeni soruyu okurken bir önceki cevabı yüksek sesle değil içinden tut.',
    animationKind: 'delay-shift',
  },
  [SPOONERISM_GAME_ID]: {
    id: SPOONERISM_GAME_ID,
    summary: 'Hece ve harfleri yer değiştirmiş ifadenin orijinal halini herkesten önce çöz.',
    steps: [
      'Karışık kelimelerin başlangıç hecelerini/harflerini zihninde takas et.',
      'Sürenin yarısında takılırsan baş harf ipucu otomatik açılır.',
      'Doğru çözenler sırasıyla 5-4-3-2 puan alır.',
    ],
    winTip: 'İfadeyi içinden sesli okuyormuş gibi hecele, anlam hemen çıkar.',
    animationKind: 'swap-tiles',
  },
  [NAME_CITY_GAME_ID]: {
    id: NAME_CITY_GAME_ID,
    summary: 'İsim, Şehir, Hayvan, Bitki, Eşya kategorilerini seçili harfle doldur!',
    steps: [
      'Rastgele gelen harfle 5 kategoriyi doldur; ilk bitiren "Dur!" der ve 10 sn kalır.',
      'Kontrol aşamasında şüpheli kelimelere itiraz edilebilir, çoğunluk karar verir.',
      'Tek yazana 20, farklı yazana 10, aynı cevaba 5 puan verilir.',
    ],
    winTip: 'Yaygın isimler yerine az bilinen hayvan ve bitkilerle 20 puan hedefle.',
    animationKind: 'word-chain',
  },
  [EMOJI_GUESS_GAME_ID]: {
    id: EMOJI_GUESS_GAME_ID,
    summary: 'Emoji dizisinin anlattığı film, dizi, şarkı, yemek veya atasözünü bil.',
    steps: [
      'Kategori ve kelime harf kalıbına bakarak emojileri yorumla.',
      '15. saniyede her kelimenin ilk harfi ipucu olarak açılır.',
      'İlk bilen 5, sonrakiler 4-3-2 puan alır.',
    ],
    winTip: 'Türkçe karakter kullanmasan da sistem doğru kabul eder.',
    animationKind: 'emoji-clue',
  },
  [ONE_CLUE_GAME_ID]: {
    id: ONE_CLUE_GAME_ID,
    summary: 'Tahminciye tek kelimelik ipucu ver; aynı ipucunu yazanlar elenir!',
    steps: [
      'Tahminci dışındakiler gizli kelimeyi görüp tek kelimelik özgün ipucu yazar.',
      'Aynı normalize edilen ipuçları birbirini sıfırlar ve tahminciye gösterilmez.',
      'Tahminci kalan ipuçlarıyla bilirse kendisi ve ipucu kalan herkes +1 puan alır.',
    ],
    winTip: 'Çok bariz ilk çağrışımı yazma; herkes aynısını yazabilir.',
    animationKind: 'bluff-cards',
  },
  [BOMB_GAME_ID]: {
    id: BOMB_GAME_ID,
    summary: 'Gösterilen heceyi içeren bir kelime yazıp fitil patlamadan bombayı pasla.',
    steps: [
      'Sıra sendeyken ekrandaki heceyi içinde barındıran yeni bir Türkçe kelime gönder.',
      'Aynı kelime bir oyunda ikinci kez kullanılamaz.',
      'Gizli fitil elinde patlarsa 1 can kaybedersin; son hayatta kalan kazanır!',
    ],
    winTip: 'Kısa ekler veya yaygın kökler düşün, aceleyle tekrar yazma.',
    animationKind: 'bomb-tick',
  },
  [STORY_CHAIN_GAME_ID]: {
    id: STORY_CHAIN_GAME_ID,
    summary: 'Sadece son cümleyi görerek ortak hikayeler yaz, sonunda sesli dinle ve kalp ver!',
    steps: [
      'Herkes açılış cümlesi yazar, sonra hikayeler elden ele dolaşır.',
      'Her adımda yalnızca önündeki hikayenin son cümlesini görüp devam ettirirsin.',
      'Açılışta "Sesli Oku" ile hikayeleri dinleyin ve en komiğine kalp verin.',
    ],
    winTip: 'Önceki cümleye beklenmedik ama mantıklı bir sürpriz ekle.',
    animationKind: 'story-book',
  },
  [WHO_MOST_GAME_ID]: {
    id: WHO_MOST_GAME_ID,
    summary: 'Soruda kimin öne çıkacağını seç ve masanın çoğunluğunu doğru tahmin et.',
    steps: [
      '"Kim daha..." sorusuna karşılık kendi seçimini ve çoğunluk tahminini işaretle.',
      'Kimin kime oy verdiği gizli kalır, sadece toplam dağılım ve unvan açılır.',
      'Çoğunluğun seçtiği kişiyi bilenler +1 puan kazanır.',
    ],
    winTip: 'Masadaki herkesin birbirini nasıl gördüğünü hesaba kat.',
    animationKind: 'herd-vote',
  },
  [THIS_OR_THAT_GAME_ID]: {
    id: THIS_OR_THAT_GAME_ID,
    summary: 'İki seçenekli eğlenceli ikilemlerde tarafını seç, zevk ikizini bul.',
    steps: [
      'Her tur çıkan ikilemden kendine yakın tarafı gizlice seç.',
      'Tüm seçimler açılınca kim hangi tarafta yer aldı görünür.',
      'Oyun sonunda en çok aynı seçeneği işaretleyen "zevk ikizi" ilan edilir.',
    ],
    winTip: 'Puan baskısı olmadan eğlenceli sohbet ve uyum testi!',
    animationKind: 'herd-vote',
  },
  [TIMING_GAME_ID]: {
    id: TIMING_GAME_ID,
    summary: 'Sayaç gizlenince zamanı içinden say ve hedef saniyede DUR’a bas.',
    steps: [
      'Hedef saniye görünür ve 3-2-1 geri sayımıyla sayaç başlar.',
      'Belli bir süre sonra sayaç gizlenir; turlar ilerledikçe daha erken gizlenir.',
      'Hedef saniyeye en yakın basan 3 puanla başlar ve sıralanır.',
    ],
    winTip: 'Eşit ritimle içinden saymak refleksi ciddi şekilde keskinleştirir.',
    animationKind: 'timing-stop',
  },
  [FAUCET_GAME_ID]: {
    id: FAUCET_GAME_ID,
    summary: 'Musluğa basılı tutup kabı doldur; perde inince hislerinle tam %100’e yaklaş.',
    steps: [
      'Doldur butonuna basılı tuttuğunca kap dolar; bir noktadan sonra perde iner.',
      'Perde inince su seviyesini görmeden basılı tutup uygun anda bırak.',
      '%100’ü taşırırsan sıfır alırsın; taşmadan en çok dolduran en yüksek puanı alır.',
    ],
    winTip: 'Başlangıçtaki akış hızını gözlemle, taşırmadan güvenli bırak!',
    animationKind: 'faucet-fill',
  },
  [ONE_TWO_GAME_ID]: {
    id: ONE_TWO_GAME_ID,
    summary:
      '3-2-1 sonrası her elde yalnızca bir kez bas! 300ms yakın basanlar çarpışıp elenir; çakışma olmazsa en son basan elenir.',
    steps: [
      '3-2-1 geri sayımı bitip düğme açıldığında stratejik bir anda yalnızca bir kez bas.',
      'Başka bir oyuncuyla 300ms aralığı içinde basarsanız ikiniz birden çarpışıp o elden elenirsiniz.',
      'Çakışma olmazsa en son basan elenir; elenen her rakip için hayatta kalanlar puan kazanır.',
    ],
    winTip: 'Herkes ilk milisaniyede basarsa çarpışma kaçınılmaz olur; ritmi şaşırt!',
    animationKind: 'herd-vote',
  },
  [WATER_FIGHT_GAME_ID]: {
    id: WATER_FIGHT_GAME_ID,
    summary: 'Daralan 5×5 arenada gizlice hareket et ve su balonu fırlat.',
    steps: [
      'Her tur aynı anda 1 kare hareket yönü (veya Bekle) ve 1 ateş yönü planla.',
      'Daralan fırtına alanı dışında kalırsan ekstra ıslanırsın.',
      'Islanma sayacın dolmadan ayakta kalan son oyuncu kazanır!',
    ],
    winTip: 'Rakiplerin sıkışacağı merkez kareleri öngörüp çapraz değil eksenden ateş et.',
    animationKind: 'water-grid',
  },
  [ONE_CARD_GAME_ID]: {
    id: ONE_CARD_GAME_ID,
    summary: 'Ortadaki kartla renk veya sayı eşleştir, elindeki tüm kartları ilk bitir.',
    steps: [
      'Sıra sendeyken ortadaki kartla aynı renk veya değerdeki kartı oyna.',
      'Elinde 2 kart varken son karttan önce mutlaka "Tek Kart!" uyarısına bas.',
      '+2, Atla, Yön Değiştir ve Renk Seç özel kartlarıyla rakipleri yavaşlat.',
    ],
    winTip: '"Tek Kart!" uyarısını unutursan ceza kartı çekersin!',
    animationKind: 'card-match',
  },
  [HIGHER_LOWER_GAME_ID]: {
    id: HIGHER_LOWER_GAME_ID,
    summary:
      'Soldaki bilinen değere bakıp sağdaki gizli değerin daha yüksek mi daha düşük mü olduğunu tahmin et!',
    steps: [
      '44 doğrulanmış Türkçe kategori veya Karışık mod seçilerek oyun başlar.',
      'Her tur gizlice "Daha fazla" ya da "Daha az" seç; doğru bilirsen +1 puan kazanırsın.',
      'Yanlış bilen veya süresi dolan 1 can kaybeder; canı biten izleyici olur, son kalan veya en yüksek puanlı kazanır.',
    ],
    winTip:
      'İlk turlarda farklar büyüktür; seri ilerledikçe değerler birbirine yaklaşır! Tek başına da /yuksek-dusuk sayfasında rekor kırabilirsin.',
    animationKind: 'herd-vote',
  },
  [FLAG_CAPITAL_GAME_ID]: {
    id: FLAG_CAPITAL_GAME_ID,
    summary: 'Bayraktan ülkeyi veya başkenti en hızlı şekilde tahmin et!',
    steps: [
      'Lobiden soru tipi, zorluk (Kolay/Orta/Zor), bölge, tur sayısı ve tur süresi seçilir.',
      'Her soruda 4 şıktan doğru olanı seç; doğru cevap 10 taban + en fazla 5 hız bonusu verir.',
      'Zor modda Romanya–Çad veya Endonezya–Monako gibi benzer bayraklar şık olarak gelir.',
    ],
    winTip:
      'Klavyeden 1–4 tuşlarıyla hız bonusu kazanabilir, /bayrak-baskent sayfasında tek başına rekor kırabilirsin!',
    animationKind: 'map-pin',
  },
  [PISTI_GAME_ID]: {
    id: PISTI_GAME_ID,
    summary:
      'Standart 52 kartlık desteyle klasik Türk Pişti: aynı değerle veya Vale ile yığını topla!',
    steps: [
      'El başında masaya 3 kapalı + 1 açık kart konur, herkese 4’er kart dağıtılır.',
      'Masadaki üst kartla aynı değeri veya Vale (J) oynayan tüm yığını alır. Tek kartı aynı değerle almak 10 puan Pişti, tek Vale’yi Vale ile almak 20 puan Vale Pişti verir.',
      'As ve Vale 1, Sinek 2 → 2, Karo 10 → 3, tek başına en çok kart toplayan +3 puan alır (kart sayısında eşitlikte çoğunluk bonusu verilmez).',
    ],
    winTip: 'Deste bitince masada kalan son kartlar son yığını alan oyuncuya gider!',
    animationKind: 'card-match',
  },
  [MANGALA_GAME_ID]: {
    id: MANGALA_GAME_ID,
    summary:
      '48 taşlık geleneksel Türk Mangalası: taşları saat yönünün tersinde dağıt, en çok taşı hazinene topla!',
    steps: [
      'Kendi tarafındaki kuyudan taşları al: birden fazla taş varsa ilk taş kendi kuyusunda kalır, tek taş varsa bir sonraki kuyuya geçer.',
      'Son taş kendi hazinene düşerse tekrar oynarsın; rakip kuyuda çift sayı yaparsan o kuyuyu, kendi boş kuyuna düşüp karşısı doluysa iki kuyuyu birden alırsın.',
      'Bir tarafın tüm kuyuları boşalınca oyun biter; kuyularını ilk boşaltan oyuncu rakibin kuyularında kalan tüm taşları kendi hazinesine alır.',
    ],
    winTip:
      '3–4 kişilik odalarda tek oyunda host 2 oyuncu seçer, turnuvada sırayla eşleşmeler oynanır!',
    animationKind: 'water-grid',
  },
  [TURKISH_CHECKERS_GAME_ID]: {
    id: TURKISH_CHECKERS_GAME_ID,
    summary:
      'Klasik 8×8 Türk Daması: ileri ve yana oyna, zorunlu en çok taş alan atlamayı yap, Dama ol!',
    steps: [
      'Normal taşlar yalnızca ileri ve yana 1 kare gider (çapraz yok); son sıraya ulaşan taş taçlı Dama olur ve her yönde dik istediği kadar gidebilir.',
      'Alma ZORUNLUDUR ve çoğunluk kuralı geçerlidir: birden fazla alma seçeneği varsa en çok taşı alan zinciri adım adım oynamalısın.',
      'Alınan taşlar hamle bittikten sonra kalkar; aynı taşın üstünden iki kez atlanamaz. 1v1 Dama veya 50 hamle kuralında oyun berabere biter.',
    ],
    winTip:
      '3–4 kişilik odalarda tek oyunda host 2 oyuncu seçer, turnuvada sırayla eşleşmeler oynanır!',
    animationKind: 'water-grid',
  },
  [OKEY101_GAME_ID]: {
    id: OKEY101_GAME_ID,
    summary:
      '106 taşlı geleneksel 101 Okey: elini 101+ seri ya da 5 çiftle aç, taşlarını işle ve en az ceza puanıyla bitir!',
    steps: [
      'Her elde 21 (başlayan 22) taş dağıtılır; Gösterge taşının bir üst sayısı o elin Joker Okey’idir (13’ün üstü 1). Sahte Okey, Okey’in gerçek değerini temsil eder.',
      'Sıranda ortadan veya solundakinin attığı taştan çek. Toplamı en az 101 olan geçerli perlerle (3–4’lü grup veya 3+ ardışık seri; 12-13-1 geçerli, 13-1-2 geçersiz) ya da 5 çiftle el açabilir, açtıktan sonra masadaki perlere taş işleyebilirsin.',
      'El açamayana 202 ceza puanı, açana elinde kalan taşların toplamı (kullanılmayan Okey 101 ceza) yazılır. Okey atarak bitiren diğer herkesin o elki cezasını 2’ye katlar; en düşük toplam ceza kazanır.',
    ],
    winTip:
      'Istakada taş taşımak için önce taşa sonra hedef yuvaya dokun; renkler şekillerle (● ■ ▲ ◆) de ayrılır.',
    animationKind: 'card-match',
  },
  [SECRET_COUNTER_GAME_ID]: {
    id: SECRET_COUNTER_GAME_ID,
    summary: 'Ortak sayacı hedefe taşırken yalnızca sana özel gizli sayıyı yönet.',
    steps: [
      'Ortak sayacı +1 veya -1 ile hedef sayıya ulaştırmaya çalış.',
      'Alt karttaki gizli sayını yalnız sen görür, istersen yenileyebilirsin.',
      'Hedef sayıya ulaşıldığında oyun tamamlanır.',
    ],
    winTip: 'Lobiden hedef sayacı 10–50 arası ayarlayabilirsin.',
    animationKind: 'counter-vault',
  },
  [BACKROOMS_GAME_ID]: {
    id: BACKROOMS_GAME_ID,
    summary:
      'Sarı koridorlarda devriye gezen varlıktan kaçarak tüm sinyal parçalarını topla ve çıkışa ulaş.',
    steps: [
      'Fenerini (F) ve depar enerjini (Shift) idareli kullanarak haritadaki tüm sinyal parçalarını topla.',
      'Varlık yaklaştıkça akıl sağlığın azalır; yakalanırsan ya da akıl sağlığın tükenirse oyundan düşersin.',
      'Tüm sinyaller toplanınca açılan kırmızı çıkış kapısına canlı ulaşan oyuncular kazanır!',
    ],
    winTip:
      'Canavarı fener açıkken uzaktan üzerine çekebilirsin; köşelerde depar için dayanıklılık sakla.',
    animationKind: 'bomb-tick',
  },
  [SKY_DROP_GAME_ID]: {
    id: SKY_DROP_GAME_ID,
    summary:
      'Çok katlı altıgen arenada bastığın her karo saniyeler içinde düşer — özel karoları kullan, rakiplerini it ve son ayakta kalan ol!',
    steps: [
      'PC’de WASD + Boşluk ile zıpla, Shift ile atıl; mobilde joystick + Zıpla ve Atıl tuşlarını kullan.',
      'Yeşil zıplama karosu fırlatır, buz kaydırır, altın 2 kat dayanır, kırmızı şok karosu çökünce çevresini çatlatır!',
      'Atılırken rakibe çarparsan onu savurabilirsin; altın yıldızlar +15 puan verir ve atılma süreni sıfırlar.',
    ],
    winTip:
      'Yıldız toplayarak atılma (Shift) bekleme süreni anında sıfırlayabilir, rakiplerini kenardan itebilirsin.',
    animationKind: 'hex-drop',
  },
  [KINGDOM_WAR_GAME_ID]: {
    id: KINGDOM_WAR_GAME_ID,
    summary:
      '5 krallıktan birini ve maç modunu (Normal 10 dk / Uzun 20 dk / Destansı 30 dk) seç; ekonomini ve ordunu geliştir, ortak arenada gruplarını diz ve taktiksel savaşta zafere ulaş!',
    steps: [
      'Krallık & Hazırlık: Alt çubuktaki "İnşa / Araştır" menüsünden veya haritadaki binalardan Yönetim Binasını (Sv.1-4), Kışlayı (Sv.1-3), Çiftlik, Depo ve Demirci teknolojilerini yönet; yükseltme hazır olunca binada ⬆ oku belirir. Tükenen kaynaklar için yeni alanlar aç, Gözcü Kulesiyle rakibin ordusunu keşfet.',
      'Birlikler & Dizilim (2 dk · Uzun/Destansı 3 dk): Kışla Sv.1’de Piyade, Okçu, Mızraklı; Sv.2’de Kalkanlı (oklara %55 dayanıklı); Sv.3’te Keşiş (iyileştirir) ve Elit birimler açılır. Arenada aynı tipten çoklu grup böl, cephe yönü seç veya hazır dizilim uygula; 3+ oyuncuda ittifak kurabilirsin.',
      'Savaş (maks. 5 dk): Mızraklı > Piyade > Okçu > Mızraklı (×1.5 hasar). Yandan +%25, arkadan +%50 hasar; Okçu Tepesi (+menzil/+hasar) ve yavaşlatan Orman arazisiyle grup bazlı saldırı/savunma/konum emirleri ver!',
    ],
    winTip:
      'Yönetim Binası ve Kışlayı erkenden Sv.2-3’e çıkararak Kalkanlı, Keşiş ve Elit birlikleri aç; savaşta okçularını tepeye çıkarıp yan/arka darbe indir!',
    animationKind: 'kingdom-scene',
  },
  [PIRATE_ISLANDS_GAME_ID]: {
    id: PIRATE_ISLANDS_GAME_ID,
    summary:
      '10/20/30 dk seçilebilir ada fazında ekonomini büyüt, tersanede gemi gövdeni ve yuvalarını donat, 3 dakikalık deniz savaşında son kalan korsan ol!',
    steps: [
      'Ada: İşçilerini kereste, demir ve altına dağıt; Korsan Konağı ile tavan seviyeyi aç, hazine seferleri ve pazarla tersane öncesi kaynak biriktir.',
      'Tersane: Hızlı, Dengeli veya Ağır gövde seç; sınırlı yuvalara Yan Top, Havan, Zırh, Yelken ve Tayfa tak. İstersen altın ödeyip rakiplerini gözetle!',
      'Deniz Savaşı (maks. 3 dk): Dokunarak gemiyi yönlendir; yan toplar menzilde otomatik ateşler, havanı hedef seçip at. Adaları siper al ve arkadan vurarak x1.6 hasar ver!',
    ],
    winTip:
      'Tersane Vinçleri binasını yükseltmek ekstra donanım yuvası açar; savaşta düşmanın kıçına dolanıp arkadan vuruş yap!',
    animationKind: 'pirate-islands',
  },
};

export function getGameGuide(gameId: string): GameHowToPlayGuide {
  return (
    GAME_GUIDES[gameId] ?? {
      id: gameId,
      summary: 'Arkadaşlarınla aynı odada gerçek zamanlı oyna.',
      steps: [
        'Lobide hazır ol ve oyun ayarlarını kontrol et.',
        'Tur yönergelerini izleyerek hamleni zamanında gönder.',
        'Oyun sonunda skor tablosunda zirveye çık!',
      ],
      winTip: 'Bağlantın koparsa aynı oda linkiyle geri dönebilirsin.',
      animationKind: 'herd-vote',
    }
  );
}
