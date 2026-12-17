import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Gizlilik ve Kullanım — Parti Kutusu',
  description: 'Parti Kutusu gizlilik ilkeleri: hesap yok, izleme çerezi yok, veriler geçicidir.',
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-12">
      <div className="party-card flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Gizlilik ve Kullanım İlkeleri
            </h1>
            <p className="text-xs text-slate-300">
              Hesap yok, takip çerezi yok, yalnızca arkadaş grubunla anlık oyun.
            </p>
          </div>
        </div>

        <section className="flex flex-col gap-2 text-sm leading-relaxed text-slate-300">
          <h2 className="font-display text-base font-bold text-white">1. Hangi Veriler Tutulur?</h2>
          <p>
            Parti Kutusu’nda kullanıcı hesabı, şifre, e-posta veya kalıcı veritabanı bulunmaz. Odaya
            katılırken girdiğin takma ad, seçtiğin renk ve oyun sırasındaki cevap/çizimlerin
            yalnızca aktif oyun odası süresince sunucunun geçici belleğinde (RAM) tutulur.
          </p>
        </section>

        <section className="flex flex-col gap-2 text-sm leading-relaxed text-slate-300">
          <h2 className="font-display text-base font-bold text-white">
            2. Saklama Süresi ve Silinme
          </h2>
          <p>
            Bağlantın koparsa 60 saniye içinde aynı odaya dönebilmen için tarayıcının{' '}
            <code>localStorage</code> alanında oda koduna özel rastgele üretilmiş bir oturum
            anahtarı saklanır. Tüm oyuncular ayrıldığında oda en fazla 5 dakika içinde sunucu
            belleğinden kalıcı olarak silinir.
          </p>
        </section>

        <section className="flex flex-col gap-2 text-sm leading-relaxed text-slate-300">
          <h2 className="font-display text-base font-bold text-white">3. Analitik ve Çerezler</h2>
          <p>
            Bu uygulamada üçüncü taraf reklam, pazarlama veya kullanıcı takip çerezi ve analitik
            kodu kullanılmamaktadır. Güvenlik ve kötüye kullanım önleme amacıyla yalnızca anlık
            bağlantı hız sınırları sunucu belleğinde değerlendirilir.
          </p>
        </section>

        <section className="flex flex-col gap-2 text-sm leading-relaxed text-slate-300">
          <h2 className="font-display text-base font-bold text-white">
            4. Topluluk ve İçerik Güvenliği
          </h2>
          <p>
            Oda kurucusu (host) lobi ayarlarından uygunsuz içerik filtresini yönetebilir ve kural
            dışı davranan oyuncuları odadan çıkarabilir.
          </p>
        </section>

        <section className="flex flex-col gap-2 text-sm leading-relaxed text-slate-300">
          <h2 className="font-display text-base font-bold text-white">
            5. Açık Kaynak ve Görsel Atıfları
          </h2>
          <p>
            Bayrak ve Başkent ile Yüksek mi Düşük mü? oyunlarında kullanılan ülke bayrağı SVG
            görselleri MIT lisanslı <code>flag-icons</code> (Panayiotis Lipiridis ve katkıda
            bulunanlar) paketinden derlenerek sunucumuzda yerel olarak barındırılmaktadır.
          </p>
          <p>
            Son Kat: Backrooms oyunundaki 3D ofis eşyaları CC0 lisanslı <code>HUMROOMS</code>{' '}
            (Orvakoz) paketinden; canavar modelleri <code>PSX Horror Monsters Free Sampler</code>{' '}
            (bitkiln) ve ekipmanlı kaşif karakteri <code>Hazmat Character</code> (MCSTEEG)
            paketlerinden lisansları dahilinde kullanılmaktadır.
          </p>
          <p>
            Son Kat: Backrooms oyunundaki 3D ofis eşyaları CC0 lisanslı{' '}
            <code>HUMROOMS</code> (Orvakoz) paketinden; canavar modelleri{' '}
            <code>PSX Horror Monsters Free Sampler</code> (bitkiln) ve ekipmanlı kaşif
            karakteri <code>Hazmat Character</code> (MCSTEEG) paketlerinden lisansları dahilinde
            kullanılmaktadır.
          </p>
        </section>

        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-bold text-white transition hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
            Ana Sayfaya Dön
          </Link>
        </div>
      </div>
    </div>
  );
}
