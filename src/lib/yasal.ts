/**
 * Yasal ve yardım sayfalarının metinleri (Türkçe).
 * Metinler 6502 sayılı Tüketicinin Korunması Hakkında Kanun, Mesafeli Sözleşmeler Yönetmeliği ve
 * 6698 sayılı KVKK'nın genel çerçevesine göre hazırlanmış şablonlardır; yayından önce bir hukukçuya
 * kontrol ettirilmeli ve firma bilgileri (src/lib/firma.ts) doldurulmalıdır.
 */
import { bilgi, firma } from "./firma";

export type Bolum = { baslik?: string; paragraflar?: string[]; maddeler?: string[] };
export type YasalSayfa = { baslik: string; ozet: string; bolumler: Bolum[] };

const satici = () => [
  `Ünvan: ${bilgi(firma.unvan)}`,
  `Adres: ${bilgi(firma.adres)}`,
  `Telefon: ${bilgi(firma.telefon)}`,
  `E-posta: ${bilgi(firma.eposta)}`,
  `MERSİS No: ${bilgi(firma.mersis)}`,
  `Vergi Dairesi / No: ${bilgi(firma.vergiDairesi)} / ${bilgi(firma.vergiNo)}`,
];

export function yasalSayfalar(): Record<string, YasalSayfa> {
  const ad = firma.unvan || firma.marka;
  return {
    kvkk: {
      baslik: "KVKK Aydınlatma Metni",
      ozet: "Kişisel verilerinizin hangi amaçla, nasıl işlendiği ve haklarınız.",
      bolumler: [
        {
          baslik: "Veri sorumlusu",
          paragraflar: [`6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") uyarınca veri sorumlusu ${ad}'dir.`],
          maddeler: satici(),
        },
        {
          baslik: "İşlenen kişisel veriler",
          maddeler: [
            "Kimlik ve iletişim bilgileri: ad soyad, telefon, e-posta, şehir, teslimat adresi.",
            "Sipariş bilgileri: seçtiğiniz ürünler, adetler, sipariş notları ve kaydettiğiniz oda tasarımı (ölçüler ve yerleşim).",
            "İşlem güvenliği bilgileri: IP adresi ve tarayıcı bilgileri gibi teknik kayıtlar.",
          ],
        },
        {
          baslik: "Oda fotoğraflarınız",
          paragraflar: [
            "\"Odam\" özelliğinde yüklediğiniz oda fotoğrafları ve oda tasarımlarınız yalnızca kendi cihazınızda (tarayıcınızda) saklanır; sunucularımıza kaydedilmez.",
            "Otomatik ölçüm ve yapay zekâ fotoğrafı özelliklerini kullandığınızda fotoğraf, yalnızca o işlem için yapay zekâ hizmet sağlayıcısına (Google, Vercel AI Gateway üzerinden) iletilir.",
          ],
        },
        {
          baslik: "İşleme amaçları ve hukuki sebepler",
          maddeler: [
            "Siparişinizin alınması, ödeme, teslimat ve montajın yapılması (sözleşmenin kurulması ve ifası).",
            "Satış sonrası destek, garanti ve iade süreçlerinin yürütülmesi (hukuki yükümlülük ve sözleşmenin ifası).",
            "Yasal kayıt tutma yükümlülüklerinin yerine getirilmesi (hukuki yükümlülük).",
            "Açık rızanız olması hâlinde kampanya ve bilgilendirme iletileri gönderilmesi.",
          ],
        },
        {
          baslik: "Aktarım",
          paragraflar: [
            "Verileriniz; ödeme kuruluşu (" + firma.odeme + "), kargo ve montaj firmaları, barındırma ve veritabanı hizmet sağlayıcıları ile yetkili kamu kurumlarına, yalnızca yukarıdaki amaçlar için gerekli olduğu ölçüde aktarılabilir. Kart bilgileriniz tarafımızca alınmaz ve saklanmaz; ödeme " + firma.odeme + "'nin güvenli sayfasında yapılır.",
          ],
        },
        {
          baslik: "Haklarınız (KVKK m. 11)",
          maddeler: [
            "Kişisel verilerinizin işlenip işlenmediğini öğrenme ve bilgi talep etme,",
            "İşlenme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme,",
            "Aktarıldığı üçüncü kişileri bilme, eksik veya yanlış işlenmişse düzeltilmesini isteme,",
            "Silinmesini veya yok edilmesini isteme ve bu işlemlerin aktarıldığı kişilere bildirilmesini isteme,",
            "Otomatik sistemlerle analiz sonucu aleyhinize bir sonuç çıkmasına itiraz etme ve zarara uğramanız hâlinde tazminat talep etme.",
          ],
          paragraflar: [`Başvurularınızı ${bilgi(firma.eposta)} adresine ya da ${bilgi(firma.adres)} adresine yazılı olarak iletebilirsiniz.`],
        },
      ],
    },
    "gizlilik-ve-cerez": {
      baslik: "Gizlilik ve Çerez Politikası",
      ozet: "Sitemizde hangi verilerin ve tarayıcı kayıtlarının kullanıldığı.",
      bolumler: [
        {
          baslik: "Tarayıcınızda tutulanlar",
          maddeler: [
            "Sepetiniz ve stüdyo ayarlarınız (yerel depolama): siteye döndüğünüzde kaldığınız yerden devam edebilmeniz için.",
            "Odalarım (tarayıcı veritabanı): oda fotoğraflarınız ve tasarımlarınız; yalnızca sizin cihazınızda kalır, istediğiniz an silebilirsiniz.",
          ],
        },
        {
          baslik: "Çerezler",
          paragraflar: [
            "Sitemiz şu an reklam ya da takip çerezi kullanmaz. İleride analiz veya pazarlama amaçlı çerez kullanılırsa bu sayfa güncellenir ve gerekli durumlarda onayınız alınır.",
          ],
        },
        { baslik: "Kişisel verileriniz", paragraflar: ["Sipariş ve destek formlarıyla paylaştığınız bilgiler KVKK Aydınlatma Metni'nde açıklanan amaçlarla işlenir."] },
      ],
    },
    "mesafeli-satis-sozlesmesi": {
      baslik: "Mesafeli Satış Sözleşmesi",
      ozet: "Sitemizden verdiğiniz siparişlerde geçerli sözleşme hükümleri.",
      bolumler: [
        { baslik: "1. Taraflar", paragraflar: ["SATICI:"], maddeler: satici() },
        {
          paragraflar: [
            "ALICI: Siparişi veren ve sipariş formunda bilgileri yer alan kişi.",
          ],
        },
        {
          baslik: "2. Konu",
          paragraflar: [
            "Bu sözleşmenin konusu, ALICI'nın SATICI'ya ait internet sitesi üzerinden elektronik ortamda siparişini verdiği ürünlerin satışı ve teslimi ile ilgili olarak 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği hükümleri gereğince tarafların hak ve yükümlülüklerinin belirlenmesidir.",
          ],
        },
        {
          baslik: "3. Ürün, fiyat ve ödeme",
          paragraflar: [
            "Ürünün temel nitelikleri, ölçüleri, adedi, vergiler dâhil satış fiyatı, teslimat ve montaj bedeli ile ödeme şekli sipariş onayında ALICI'ya bildirilir.",
            "Kartla ödemeler " + firma.odeme + " altyapısıyla, 3D Secure ile yapılır; kart bilgileri SATICI tarafından görülmez ve saklanmaz.",
          ],
        },
        {
          baslik: "4. Teslimat",
          paragraflar: [
            "Ürün, sipariş onayında belirtilen adrese ve tarihte teslim edilir. Teslim süresi yasal 30 günlük süreyi aşamaz; kişiye özel üretilen ürünlerde süre sipariş onayında ayrıca bildirilir.",
          ],
        },
        {
          baslik: "5. Cayma hakkı",
          paragraflar: [
            "ALICI, ürünü teslim aldığı tarihten itibaren 14 gün içinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin sözleşmeden cayma hakkına sahiptir. Cayma bildirimi SATICI'nın iletişim bilgilerine yazılı olarak ya da kalıcı veri saklayıcısıyla yapılır.",
            "ALICI'nın istekleri veya kişisel ihtiyaçları doğrultusunda hazırlanan (ölçü, renk, malzeme gibi kişiye özel üretilen) ürünlerde Mesafeli Sözleşmeler Yönetmeliği m. 15 uyarınca cayma hakkı kullanılamaz.",
            "Cayma hâlinde bedel, bildirimden itibaren 14 gün içinde ödemenin yapıldığı yönteme uygun olarak iade edilir.",
          ],
        },
        { baslik: "6. Garanti", paragraflar: ["Ürünler, teslim tarihinden itibaren en az 2 yıl yasal garanti kapsamındadır. Ayıplı mal hâlinde ALICI, 6502 sayılı Kanun'daki seçimlik haklarını kullanabilir."] },
        {
          baslik: "7. Uyuşmazlıklar",
          paragraflar: [
            "Uyuşmazlıklarda, Ticaret Bakanlığınca her yıl ilan edilen parasal sınırlar dâhilinde ALICI'nın yerleşim yerindeki ya da işlemin yapıldığı yerdeki Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.",
          ],
        },
        { baslik: "8. Yürürlük", paragraflar: ["ALICI, siparişi onaylamakla bu sözleşmenin tüm koşullarını okuduğunu ve kabul ettiğini beyan eder."] },
      ],
    },
    "on-bilgilendirme": {
      baslik: "Ön Bilgilendirme Formu",
      ozet: "Siparişiniz kesinleşmeden önce bilmeniz gerekenler.",
      bolumler: [
        { baslik: "Satıcı bilgileri", maddeler: satici() },
        {
          baslik: "Ürün ve fiyat",
          paragraflar: [
            "Ürünlerin temel nitelikleri ve ölçüleri ürün sayfalarında yer alır. Vergiler dâhil toplam fiyat, teslimat ve varsa montaj bedeli sipariş onayında size bildirilir; onayınız olmadan ödeme alınmaz.",
          ],
        },
        { baslik: "Ödeme", paragraflar: ["Kart ile ödeme " + firma.odeme + " güvenli ödeme sayfasında, 3D Secure doğrulamasıyla yapılır."] },
        { baslik: "Teslimat", paragraflar: ["Teslim süresi ürüne göre değişir ve sipariş onayında bildirilir; yasal üst sınır 30 gündür."] },
        {
          baslik: "Cayma hakkı",
          paragraflar: [
            "Teslimden itibaren 14 gün içinde cayma hakkınız vardır. Kişiye özel üretilen ürünlerde cayma hakkı bulunmaz. Ayrıntılar: İptal ve İade sayfası.",
          ],
        },
        { baslik: "Şikâyet ve itiraz", paragraflar: ["Şikâyetlerinizi satış sonrası destek formundan iletebilir; uyuşmazlıklarda Tüketici Hakem Heyetlerine başvurabilirsiniz."] },
      ],
    },
    "iptal-ve-iade": {
      baslik: "İptal ve İade",
      ozet: "Siparişinizi nasıl iptal eder ya da iade edersiniz.",
      bolumler: [
        { baslik: "Sipariş iptali", paragraflar: ["Ürün üretime ya da sevkiyata alınmadan önce siparişinizi ücretsiz iptal edebilirsiniz. Satış sonrası destek formundan ya da sizi arayan temsilcimize bildirmeniz yeterlidir."] },
        {
          baslik: "Cayma hakkı ve iade",
          maddeler: [
            "Teslimden itibaren 14 gün içinde, gerekçe göstermeden iade edebilirsiniz.",
            "Ürün kullanılmamış, hasarsız ve mümkünse orijinal ambalajında olmalıdır.",
            "İade bedeli, ürün bize ulaştıktan sonra en geç 14 gün içinde ödeme yaptığınız yönteme iade edilir.",
            "Kişiye özel ölçü, renk ya da malzemeyle üretilen ürünlerde yasal cayma hakkı bulunmaz.",
          ],
        },
        { baslik: "Hasarlı ya da hatalı teslimat", paragraflar: ["Teslimatta hasar görürseniz lütfen tutanak tutturun ve fotoğrafını çekin; 48 saat içinde satış sonrası destek formundan bize bildirin. Ayıplı ürünlerde değişim, onarım, bedel indirimi ya da iade haklarınız saklıdır."] },
      ],
    },
    "teslimat-ve-montaj": {
      baslik: "Teslimat ve Montaj",
      ozet: "Siparişiniz evinize nasıl gelir.",
      bolumler: [
        {
          maddeler: [
            "Siparişinizin ardından sizi arayarak teslim tarihini ve montaj ihtiyacını birlikte planlıyoruz.",
            "Teslim süresi ürüne ve üretim durumuna göre değişir; sipariş onayında size yazılı olarak bildirilir.",
            "Gardırop, dolap ve kahve köşesi gibi büyük parçalar için montaj ekibimizin ölçü ve kurulum yapabilmesi adına teslim adresindeki kapı, koridor ve asansör ölçülerini önceden paylaşmanızı rica ederiz.",
            "Duvara asılan ürünlerde (ayna, tablo, raf) duvarın türüne uygun bağlantı malzemesi kullanılır.",
          ],
        },
        { baslik: "Odanızda deneyin", paragraflar: ["Sipariş vermeden önce \"Odamda Dene\" ile ürünün odanıza sığıp sığmadığını gerçek ölçüleriyle kontrol edebilirsiniz."] },
      ],
    },
    garanti: {
      baslik: "Garanti",
      ozet: "Ürünleriniz yasal garanti kapsamındadır.",
      bolumler: [
        {
          maddeler: [
            "Tüm ürünler teslim tarihinden itibaren en az 2 yıl yasal garanti kapsamındadır.",
            "Garanti; üretim ve malzeme kaynaklı kusurları kapsar. Kullanım hatası, nem, aşırı ısı ya da yetkisiz müdahaleden kaynaklanan hasarlar kapsam dışıdır.",
            "Garanti talebinizi satış sonrası destek formundan, ürünün fotoğrafıyla birlikte iletebilirsiniz.",
          ],
        },
      ],
    },
  };
}

export const yasalBasliklar: { slug: string; ad: string }[] = [
  { slug: "kvkk", ad: "KVKK Aydınlatma Metni" },
  { slug: "gizlilik-ve-cerez", ad: "Gizlilik ve Çerez Politikası" },
  { slug: "mesafeli-satis-sozlesmesi", ad: "Mesafeli Satış Sözleşmesi" },
  { slug: "on-bilgilendirme", ad: "Ön Bilgilendirme Formu" },
];

export const yardimBasliklar: { href: string; ad: string }[] = [
  { href: "/sss", ad: "Sıkça Sorulan Sorular" },
  { href: "/satis-sonrasi", ad: "Satış Sonrası Destek" },
  { href: "/yasal/teslimat-ve-montaj", ad: "Teslimat ve Montaj" },
  { href: "/yasal/iptal-ve-iade", ad: "İptal ve İade" },
  { href: "/yasal/garanti", ad: "Garanti" },
];
