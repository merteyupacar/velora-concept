/**
 * Ürüne özel tanıtım sayfası içerikleri.
 * Metinler yalnızca katalogda görünen bilgilere dayanır. Burada kaydı olmayan
 * (ör. sonradan Supabase'e eklenen) ürünler genel şablonla gösterilir.
 */
export type StoryFeature = {
  eyebrow: string;
  title: string;
  text: string;
  image: "main" | "detail";
  /** Görselin hangi bölgesine yakınlaşılacağı (CSS object-position) ve ölçek. */
  position: string;
  zoom: number;
};

export type Story = {
  /** Sayfa teması */
  bg: string;
  fg: string;
  muted: string;
  accent: string;
  surface: string;
  /** Kahramanın üstündeki tek cümle */
  headline: string;
  /** Büyük puntolu anlatım; *yıldız* arasındaki sözcükler vurgulanır */
  statement: string;
  /** Rakamlarla ürün */
  numbers: { value: string; unit?: string; label: string }[];
  features: StoryFeature[];
};

export const stories: Record<string, Story> = {
  "mokka-kahve-kosesi": {
    bg: "#16110e",
    fg: "#f6ede1",
    muted: "#a8998a",
    accent: "#f0a35a",
    surface: "#211a15",
    headline: "Kahvenin kendi köşesi.",
    statement:
      "Fincanlar *camın ardında* sergilenir. *Sıcak ışık* tezgâha düşer. Çekmece ve dolaplar, kahveye dair her şeyi *gözden uzak* tutar.",
    numbers: [
      { value: "3", label: "cam kapaklı vitrin bölmesi" },
      { value: "1", label: "geniş çekmece" },
      { value: "3", label: "kapaklı alt dolap" },
      { value: "220", unit: "cm", label: "yükseklik" },
    ],
    features: [
      {
        eyebrow: "Vitrin",
        title: "Fincanlarınız sahnede.",
        text: "Cam kapaklı üst raflar fincanları sergiler; koyu çerçeveler camı ince bir çizgiyle sınırlar.",
        image: "detail",
        position: "50% 50%",
        zoom: 1,
      },
      {
        eyebrow: "Işık",
        title: "Akşamı yumuşatan sıcak ışık.",
        text: "Sıcak ışık açık tezgâhı aydınlatır; kahve hazırladığınız yüzey her zaman görünür kalır.",
        image: "main",
        position: "42% 50%",
        zoom: 1.7,
      },
      {
        eyebrow: "Saklama",
        title: "Her ekipmana bir yer.",
        text: "Geniş çekmece ve alt dolaplar kahve ekipmanlarına yer açar.",
        image: "main",
        position: "50% 82%",
        zoom: 1.6,
      },
    ],
  },
  "arden-ahsap-konsol": {
    bg: "#1b120d",
    fg: "#f5eadc",
    muted: "#ab9684",
    accent: "#d98a4e",
    surface: "#271a13",
    headline: "Ahşabın yatay sessizliği.",
    statement:
      "Kulp yok; yalnızca *ahşabın damarı* var. Dört ön panel tek bir çizgide birleşir, *kısa ayaklar* alçak gövdeyi yerden hafifçe kaldırır.",
    numbers: [
      { value: "160", unit: "cm", label: "kesintisiz yatay çizgi" },
      { value: "4", label: "kulpsuz ön panel" },
      { value: "40", unit: "cm", label: "alçak gövde yüksekliği" },
      { value: "35", unit: "cm", label: "derinlik" },
    ],
    features: [
      {
        eyebrow: "Yüzey",
        title: "Damarlar soldan sağa akar.",
        text: "Kulpsuz ön paneller, ahşabın yatay damarlarını öne çıkarır.",
        image: "main",
        position: "38% 70%",
        zoom: 1.7,
      },
      {
        eyebrow: "Duruş",
        title: "Yere yakın, havada gibi.",
        text: "Kısa ayaklar alçak gövdeyi tamamlar; gövdenin altında ince bir gölge çizgisi kalır.",
        image: "detail",
        position: "50% 50%",
        zoom: 1,
      },
      {
        eyebrow: "Kullanım",
        title: "Üstü sizin sahneniz.",
        text: "160 cm'lik düz üst yüzey; lamba, vazo ve günlük eşyalar için geniş bir alan bırakır.",
        image: "main",
        position: "72% 42%",
        zoom: 1.6,
      },
    ],
  },
  "luna-puf": {
    bg: "#efe3d2",
    fg: "#1e1511",
    muted: "#7d6a5b",
    accent: "#8f6331",
    surface: "#e4d5c0",
    headline: "Bir kıvrım, bir minder.",
    statement:
      "*Siyah lake* gövde minderi iki yandan sarar. Kahverengi ve krem *kazayağı deseni*, gövdenin *kıvrımını* öne çıkarır.",
    numbers: [
      { value: "60", unit: "cm", label: "genişlik" },
      { value: "42", unit: "cm", label: "oturma yüksekliği" },
      { value: "2", label: "malzeme: lake ahşap ve dokuma kumaş" },
      { value: "1", label: "kesintisiz kıvrım" },
    ],
    features: [
      {
        eyebrow: "Gövde",
        title: "Minderi saran tek çizgi.",
        text: "Siyah lake boyalı ahşap gövde, oturma minderini iki yandan sarar.",
        image: "detail",
        position: "50% 50%",
        zoom: 1,
      },
      {
        eyebrow: "Kumaş",
        title: "Yakından bakınca desen.",
        text: "Kahverengi ve krem tonlarındaki kazayağı desenli dokuma kumaş, uzaktan sıcak bir ton, yakından ince bir örgü olarak okunur.",
        image: "main",
        position: "50% 34%",
        zoom: 1.9,
      },
      {
        eyebrow: "Biçim",
        title: "Yarım ay, tam denge.",
        text: "Minderin yuvarlak altı gövdenin kıvrımına oturur; desen kıvrımı öne çıkarır.",
        image: "main",
        position: "38% 62%",
        zoom: 1.5,
      },
    ],
  },
  "lavin-gardirop": {
    bg: "#f4f0e9",
    fg: "#1e1511",
    muted: "#7f7163",
    accent: "#a9743a",
    surface: "#e9e2d6",
    headline: "Dikeyde sakin bir ritim.",
    statement:
      "*İnce çerçeveler* düz kapak yüzeylerini çevreler. *Uzun ahşap kulplar*, alt panellerdeki *dikey kanallarla* aynı doğrultuda uzanır.",
    numbers: [
      { value: "280", unit: "cm", label: "yükseklik" },
      { value: "180", unit: "cm", label: "genişlik" },
      { value: "4", label: "membran kapak" },
      { value: "55", unit: "cm", label: "derinlik" },
    ],
    features: [
      {
        eyebrow: "Kulp",
        title: "Elinizin bulduğu çizgi.",
        text: "Ahşap tonlu uzun kulplar, kapakların birleşiminde yukarıdan aşağı uzanır.",
        image: "detail",
        position: "50% 50%",
        zoom: 1,
      },
      {
        eyebrow: "Kanallar",
        title: "Işığı tarayan yüzey.",
        text: "Alt panellerdeki dikey kanallar, kulplarla aynı doğrultuda ilerler; gün içinde ışıkla birlikte değişir.",
        image: "main",
        position: "50% 88%",
        zoom: 1.8,
      },
      {
        eyebrow: "Çerçeve",
        title: "İnce bir sınır.",
        text: "İnce çerçeveler, membran kapakların düz yüzeyini çevreler.",
        image: "main",
        position: "50% 22%",
        zoom: 1.5,
      },
    ],
  },
};

/** Kaydı olmayan ürünler için sade tema. */
export const defaultStory: Story = {
  bg: "#f8f1e7",
  fg: "#1e1511",
  muted: "#846f60",
  accent: "#9a6c38",
  surface: "#efe5d5",
  headline: "",
  statement: "",
  numbers: [],
  features: [],
};
