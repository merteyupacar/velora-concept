/**
 * Satıcı (şirket) bilgileri: yasal metinlerde, altbilgide ve iletişimde kullanılır.
 * Mesafeli Sözleşmeler Yönetmeliği gereği satıcının ünvanı, adresi, telefonu, e-postası ve
 * MERSİS / vergi numarası sözleşme ve ön bilgilendirme formunda yer almalıdır.
 * Boş bırakılan alanlar sitede "doldurulacak" olarak görünür; yayından önce doldurun.
 */
export const firma = {
  marka: "Velora Concept",
  unvan: "", // ör. "Velora Mobilya Sanayi ve Ticaret Ltd. Şti."
  adres: "",
  telefon: "",
  eposta: "",
  mersis: "",
  vergiDairesi: "",
  vergiNo: "",
  kep: "",
  /** Ödeme altyapısı (sözleşme metinlerinde anılır) */
  odeme: "PayTR",
};

export const eksik = "[doldurulacak]";
export const bilgi = (v: string) => (v && v.trim() ? v : eksik);
