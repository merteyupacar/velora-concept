"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Close, Sparkle } from "./icons";

type Mesaj = { role: "user" | "assistant"; content: string };

const KARSILAMA = "Merhaba, ben Velora Asistan. Ürün seçimi, ölçüler, odanızda deneme, sipariş ve teslimat hakkında yardımcı olabilirim. Size nasıl yardımcı olayım?";
const ONERILER = ["Odama hangi gardırop sığar?", "Odamda Dene nasıl çalışır?", "Teslimat ve iade koşulları neler?", "Makyaj masası önerir misiniz?"];
const ANAHTAR = "velora-asistan";

/** Satır içi markdown: [metin](bağlantı) ve **kalın**. */
function satirIci(metin: string, anahtar: string): ReactNode[] {
  const parcalar: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;
  let son = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(metin))) {
    if (m.index > son) parcalar.push(metin.slice(son, m.index));
    if (m[1]) {
      const href = m[2];
      const ic = href.startsWith("/");
      parcalar.push(
        ic ? (
          <Link key={`${anahtar}-${i++}`} href={href} className="font-semibold text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
            {m[1]}
          </Link>
        ) : (
          <a key={`${anahtar}-${i++}`} href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-2">
            {m[1]}
          </a>
        ),
      );
    } else {
      parcalar.push(<strong key={`${anahtar}-${i++}`}>{m[3]}</strong>);
    }
    son = re.lastIndex;
  }
  if (son < metin.length) parcalar.push(metin.slice(son));
  return parcalar;
}

function Icerik({ metin }: { metin: string }) {
  const satirlar = metin.split("\n");
  return (
    <>
      {satirlar.map((s, k) => {
        const madde = /^\s*[-*•]\s+/.test(s);
        const temiz = madde ? s.replace(/^\s*[-*•]\s+/, "") : s;
        if (!temiz.trim()) return <span key={k} className="block h-2" />;
        return madde ? (
          <span key={k} className="flex gap-2">
            <span className="mt-[0.55em] h-1 w-1 shrink-0 rounded-full bg-accent" />
            <span>{satirIci(temiz, String(k))}</span>
          </span>
        ) : (
          <Fragment key={k}>
            <span className="block">{satirIci(temiz, String(k))}</span>
          </Fragment>
        );
      })}
    </>
  );
}

export function Asistan() {
  const pathname = usePathname();
  const [acik, setAcik] = useState(false);
  const [mesajlar, setMesajlar] = useState<Mesaj[]>([]);
  const [yaziyor, setYaziyor] = useState(false);
  const [girdi, setGirdi] = useState("");
  const liste = useRef<HTMLDivElement>(null);
  const alan = useRef<HTMLTextAreaElement>(null);
  const iptal = useRef<AbortController | null>(null);

  // Konuşma sekme kapanana kadar korunur (yalnızca bu tarayıcıda).
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const kayit = sessionStorage.getItem(ANAHTAR);
        if (kayit) setMesajlar(JSON.parse(kayit));
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(ANAHTAR, JSON.stringify(mesajlar.slice(-30)));
    } catch {}
    liste.current?.scrollTo({ top: liste.current.scrollHeight, behavior: "smooth" });
  }, [mesajlar]);
  useEffect(() => {
    if (acik) setTimeout(() => alan.current?.focus(), 150);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAcik(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [acik]);

  async function gonder(metin: string) {
    const soru = metin.trim();
    if (!soru || yaziyor) return;
    const yeni: Mesaj[] = [...mesajlar, { role: "user", content: soru }];
    setMesajlar([...yeni, { role: "assistant", content: "" }]);
    setGirdi("");
    setYaziyor(true);
    const ac = new AbortController();
    iptal.current = ac;
    const ekle = (parca: string) =>
      setMesajlar((m) => {
        const kopya = m.slice();
        const son = kopya[kopya.length - 1];
        kopya[kopya.length - 1] = { ...son, content: son.content + parca };
        return kopya;
      });
    try {
      const yanit = await fetch("/api/asistan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mesajlar: yeni }),
        signal: ac.signal,
      });
      if (!yanit.ok || !yanit.body) {
        const j = await yanit.json().catch(() => ({}));
        ekle(
          j.code === "ai_unavailable"
            ? "Canlı asistanımız çok yakında hizmetinizde. Şimdilik [Sıkça Sorulan Sorular](/sss) sayfasına göz atabilir ya da [Satış Sonrası Destek](/satis-sonrasi) formundan bize yazabilirsiniz."
            : j.error ?? "Bir sorun oluştu, lütfen tekrar deneyin.",
        );
        return;
      }
      const okuyucu = yanit.body.getReader();
      const cozucu = new TextDecoder();
      for (;;) {
        const { done, value } = await okuyucu.read();
        if (done) break;
        ekle(cozucu.decode(value, { stream: true }));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") ekle("Bağlantı kurulamadı. Lütfen tekrar deneyin.");
    } finally {
      setYaziyor(false);
      iptal.current = null;
    }
  }

  function gonderForm(e: FormEvent) {
    e.preventDefault();
    gonder(girdi);
  }

  function sifirla() {
    iptal.current?.abort();
    setMesajlar([]);
  }

  const studyo = pathname.startsWith("/evinde-dene");
  if (pathname.startsWith("/admin")) return null;

  return (
    <>
      {!acik && (
        <button
          type="button"
          onClick={() => setAcik(true)}
          aria-label="Velora Asistan ile sohbet et"
          title="Velora Asistan"
          className={`group fixed bottom-4 z-[60] flex items-center gap-2.5 rounded-full border border-[#d8b878]/60 bg-ink text-cream shadow-[0_12px_40px_-12px_rgba(40,26,12,0.7)] transition-transform hover:-translate-y-0.5 md:bottom-6 ${studyo ? "left-4 p-1.5 lg:left-[424px]" : "left-4 py-2 pl-2 pr-4 md:left-6"}`}
        >
          <span className="relative grid h-9 w-9 place-items-center rounded-full bg-gradient-to-b from-[#f3dfb1] to-[#c79a5c] text-ink">
            <Sparkle width={18} height={18} />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink bg-emerald-400" />
          </span>
          {!studyo && (
            <span className="text-left leading-tight">
              <span className="block text-[0.8rem] font-semibold">Velora Asistan</span>
              <span className="hidden text-[0.66rem] text-cream/60 sm:block">Canlı yardım · çevrimiçi</span>
            </span>
          )}
        </button>
      )}

      {acik && (
        <section
          role="dialog"
          aria-label="Velora Asistan"
          className={`fixed inset-x-0 bottom-0 z-[70] flex h-[min(88dvh,680px)] flex-col overflow-hidden rounded-t-[1.75rem] border border-[#e2d3bb] bg-cream shadow-[0_30px_90px_-20px_rgba(40,26,12,0.55)] sm:inset-x-auto sm:bottom-6 sm:left-6 sm:h-[min(80dvh,640px)] ${studyo ? "lg:left-[424px]" : ""} sm:w-[400px] sm:rounded-[1.75rem]`}
        >
          <header className="on-dark relative flex items-center gap-3 bg-ink px-5 py-4 text-cream">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-b from-[#f3dfb1] to-[#c79a5c] text-ink">
              <Sparkle width={20} height={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">Velora Asistan</p>
              <p className="flex items-center gap-1.5 text-[0.7rem] text-cream/60">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Çevrimiçi · yapay zekâ
              </p>
            </div>
            {mesajlar.length > 0 && (
              <button type="button" onClick={sifirla} className="rounded-full px-2.5 py-1 text-[0.7rem] font-semibold text-cream/60 hover:text-[#e9cf98]">
                Yeni sohbet
              </button>
            )}
            <button type="button" onClick={() => setAcik(false)} aria-label="Kapat" className="grid h-9 w-9 place-items-center rounded-full text-cream/70 hover:bg-cream/10 hover:text-cream">
              <Close width={18} height={18} />
            </button>
            <span aria-hidden className="gold-rule absolute inset-x-0 bottom-0" />
          </header>

          <div ref={liste} className="flex-1 space-y-3 overflow-y-auto px-4 py-5" aria-live="polite">
            <div className="max-w-[88%] rounded-2xl rounded-tl-md border border-[#e2d3bb] bg-white px-4 py-3 text-sm leading-relaxed text-cocoa">{KARSILAMA}</div>
            {mesajlar.length === 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {ONERILER.map((o) => (
                  <button key={o} type="button" onClick={() => gonder(o)} className="rounded-full border border-[#d9c3a0] bg-white/70 px-3 py-1.5 text-xs font-medium text-cocoa transition-colors hover:border-accent hover:text-accent">
                    {o}
                  </button>
                ))}
              </div>
            )}
            {mesajlar.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-md bg-ink px-4 py-3 text-sm leading-relaxed text-cream">
                  {m.content}
                </div>
              ) : (
                <div key={i} className="max-w-[88%] rounded-2xl rounded-tl-md border border-[#e2d3bb] bg-white px-4 py-3 text-sm leading-relaxed text-cocoa">
                  {m.content ? (
                    <Icerik metin={m.content} />
                  ) : (
                    <span className="flex gap-1 py-1" aria-label="Yazıyor">
                      {[0, 1, 2].map((d) => (
                        <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent/70" style={{ animationDelay: `${d * 120}ms` }} />
                      ))}
                    </span>
                  )}
                </div>
              ),
            )}
          </div>

          <form onSubmit={gonderForm} className="border-t border-[#e2d3bb] bg-white/80 p-3">
            <div className="flex items-end gap-2 rounded-2xl border border-[#e2d3bb] bg-white px-3 py-2 focus-within:border-accent">
              <textarea
                ref={alan}
                value={girdi}
                onChange={(e) => setGirdi(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    gonder(girdi);
                  }
                }}
                rows={1}
                maxLength={1500}
                placeholder="Sorunuzu yazın…"
                aria-label="Mesajınız"
                className="max-h-28 min-h-[2.25rem] flex-1 resize-none border-0 bg-transparent py-1.5 text-[0.95rem] shadow-none !outline-none placeholder:text-clay/70"
              />
              <button
                type="submit"
                disabled={!girdi.trim() || yaziyor}
                aria-label="Gönder"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#f3dfb1] to-[#c79a5c] text-ink transition-opacity disabled:opacity-40"
              >
                <ArrowRight width={18} height={18} />
              </button>
            </div>
            <p className="mt-2 text-center text-[0.62rem] text-clay">Yapay zekâ yanıtları hata içerebilir. Kart bilgisi paylaşmayın.</p>
          </form>
        </section>
      )}
    </>
  );
}
