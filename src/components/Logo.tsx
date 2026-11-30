export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex flex-col leading-none ${className}`} aria-label="Velora Concept">
      <span className="font-display text-[1.55rem] font-semibold tracking-[0.3em]">
        VELORA
      </span>
      <span className="mt-1 flex items-center gap-2 text-[0.5rem] font-semibold tracking-[0.52em] text-accent">
        <span className="h-px flex-1 bg-current opacity-60" />
        CONCEPT
        <span className="h-px flex-1 bg-current opacity-60" />
      </span>
    </span>
  );
}
