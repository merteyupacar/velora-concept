import type { Metadata } from "next";
import Link from "next/link";
import { Reveal } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "Sıkça Sorulan Sorular",
  description: "Odamda Dene, sipariş, ödeme, teslimat, iade ve garanti hakkında sık sorulan sorular.",
};

const gruplar: { baslik: string; sorular: [string, string][] }[] = [
  {
    baslik: "Odamda Dene",
    sorular: [
      ["Mobilyayı kendi odamda nasıl görürüm?", "“Odamda Dene” sayfasında odanızın fotoğrafını çekin ya da yükleyin, odanıza bir ad verin. Ardından mobilyaları listeden ekleyip sürükleyerek yerleştirin. İsterseniz aynı odayı 3D olarak da gezebilirsiniz."],
      ["Ölçüler gerçek mi?", "Evet. Her ürün katalogdaki gerçek genişlik, yükseklik ve derinliğiyle yerleştirilir. Odanızın ölçülerini doğru girdiğinizde ürünün sığıp sığmadığını santimiyle görürsünüz."],
      ["Oda fotoğrafım nereye kaydediliyor?", "Yalnızca sizin cihazınıza (tarayıcınıza). Sunucularımıza kaydedilmez; “Odalarım” listesinden istediğiniz an silebilirsiniz."],
      ["Telefonda artırılmış gerçeklik (AR) var mı?", "Evet. Ürün sayfasında “Odanda Gör (AR)” düğmesine dokunduğunuzda ürün, telefon kameranızla odanıza gerçek ölçüsünde yerleşir. Aynalar ve tablolar duvara yerleşir."],
    ],
  },
  {
    baslik: "Sipariş ve ödeme",
    sorular: [
      ["Nasıl sipariş veririm?", "Ürünleri sepete ekleyin ya da “Odadakileri Satın Al” deyin, iletişim bilgilerinizi bırakıp siparişi gönderin. Fiyat, teslimat ve montajı netleştirmek için sizi arıyoruz."],
      ["Hangi ödeme yöntemleri geçerli?", "Kredi ve banka kartlarıyla ödeme PayTR güvenli ödeme altyapısıyla, 3D Secure doğrulamasıyla yapılır. Kart bilgileriniz tarafımızca görülmez ve saklanmaz."],
      ["Ölçü ya da renk değişikliği yapılabilir mi?", "Siparişiniz sırasında bize iletin; uygun ürünlerde size özel üretim seçeneklerini birlikte değerlendiririz. Kişiye özel üretilen ürünlerde yasal cayma hakkı bulunmadığını hatırlatırız."],
    ],
  },
  {
    baslik: "Teslimat, iade ve garanti",
    sorular: [
      ["Teslimat ne kadar sürer?", "Ürüne ve üretim durumuna göre değişir; sipariş onayında size yazılı olarak bildirilir. Yasal üst sınır 30 gündür."],
      ["Montaj yapılıyor mu?", "Montaj gerektiren ürünlerde kurulumu planlamak için sizinle teslimattan önce iletişime geçiyoruz."],
      ["İade hakkım var mı?", "Teslimden itibaren 14 gün içinde gerekçe göstermeden cayma hakkınız vardır. Kişiye özel üretilen ürünler bu hakkın dışındadır. Ayrıntılar İptal ve İade sayfasında."],
      ["Garanti süresi ne kadar?", "Ürünler teslimden itibaren en az 2 yıl yasal garanti kapsamındadır."],
    ],
  },
];

export default function SSS() {
  return (
    <div className="mx-auto max-w-[1000px] px-5 pb-24 pt-12 md:px-10 md:pt-20">
      <p className="eyebrow rise">Yardım</p>
      <h1 className="display rise mt-3 text-5xl md:text-7xl">
        Sıkça sorulan <em>sorular</em>
      </h1>
      <p className="rise mt-5 max-w-xl text-cocoa/75">Aradığınızı bulamazsanız satış sonrası destek ekibimize yazın; size dönelim.</p>
      <div className="mt-14 space-y-12">
        {gruplar.map((g) => (
          <Reveal key={g.baslik}>
            <h2 className="eyebrow !text-accent">{g.baslik}</h2>
            <div className="mt-4 divide-y divide-[#e2d3bb] overflow-hidden rounded-[1.5rem] border border-[#e2d3bb] bg-white/70">
              {g.sorular.map(([s, c]) => (
                <details key={s} className="group px-5 py-4 md:px-7">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-semibold marker:hidden">
                    {s}
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#d9c3a0] text-accent transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 max-w-3xl leading-relaxed text-cocoa/80">{c}</p>
                </details>
              ))}
            </div>
          </Reveal>
        ))}
      </div>
      <div className="mt-16 flex flex-col items-start gap-4 rounded-[1.75rem] border border-[#e2d3bb] bg-sand/70 p-7 sm:flex-row sm:items-center sm:justify-between md:p-9">
        <div>
          <p className="display text-3xl">Sorunuz mu var?</p>
          <p className="mt-1 text-sm text-clay">Satış sonrası destek ekibimiz yardımcı olsun.</p>
        </div>
        <Link href="/satis-sonrasi" className="btn btn-accent">
          Destek Talebi Oluştur
        </Link>
      </div>
    </div>
  );
}
