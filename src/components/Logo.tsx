/** Dört köşeli yıldız: logodaki süs. */
function Star({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12C7.2 11.1 11.1 7.2 12 0Z" fill="currentColor" />
    </svg>
  );
}

/**
 * Velora Concept sözcük markası — logonun dizgisine göre:
 * bronz serif "VELORA", iki yanında ince çizgiyle "CONCEPT".
 * `full` ile alt satır ("Furniture & Living") ve yıldız da gösterilir.
 */
export function Logo({ className = "", full = false, light = false }: { className?: string; full?: boolean; light?: boolean }) {
  const bronze = light ? "text-bronze-light" : "text-bronze";
  const line = light ? "bg-[#cfa66a]" : "bg-[#9a6c38]";
  const sub = light ? "text-cream/80" : "text-ink";
  return (
    <span className={`inline-flex flex-col items-stretch leading-none ${className}`} aria-label="Velora Concept — Furniture & Living">
      <span className={`font-display font-semibold tracking-[0.2em] ${bronze} ${full ? "text-5xl md:text-6xl" : "text-[1.7rem]"}`} style={{ marginRight: "-0.2em" }}>
        VELORA
      </span>
      <span className={`flex items-center gap-2 font-semibold ${sub} ${full ? "mt-3 text-[0.7rem] tracking-[0.62em]" : "mt-1 text-[0.5rem] tracking-[0.55em]"}`}>
        <span className={`h-px flex-1 ${line} opacity-70`} />
        <span style={{ marginRight: "-0.55em" }}>CONCEPT</span>
        <span className={`h-px flex-1 ${line} opacity-70`} />
      </span>
      {full && (
        <>
          <span className={`mt-3 text-center text-[0.56rem] font-medium tracking-[0.5em] ${sub} opacity-80`} style={{ marginRight: "-0.5em" }}>
            FURNITURE &amp; LIVING
          </span>
          <Star className={`mx-auto mt-4 h-3.5 w-3.5 ${light ? "text-[#cfa66a]" : "text-[#9a6c38]"}`} />
        </>
      )}
    </span>
  );
}
