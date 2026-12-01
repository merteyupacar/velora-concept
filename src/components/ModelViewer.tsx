"use client";

import { useEffect, useRef, useState } from "react";
import { Phone } from "./icons";

type MVElement = HTMLElement & { canActivateAR?: boolean; activateAR?: () => void };

/**
 * <model-viewer> sarmalayıcısı: 3D inceleme + AR.
 * AR'da model gerçek ölçüsünde (ar-scale="fixed") zemine yerleştirilir.
 * Android: WebXR / Scene Viewer · iOS: Quick Look (USDZ otomatik üretilir).
 */
export function ModelViewer({
  src,
  alt,
  autoRotate = true,
  showAr = true,
  placement = "floor",
  className = "",
  orbit = "-28deg 76deg auto",
}: {
  src: string;
  alt: string;
  autoRotate?: boolean;
  showAr?: boolean;
  placement?: "floor" | "wall";
  className?: string;
  orbit?: string;
}) {
  const ref = useRef<MVElement>(null);
  const [ready, setReady] = useState(false);
  const [canAr, setCanAr] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    import("@google/model-viewer").then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const el = ref.current;
    if (!el) return;
    const check = () => setCanAr(Boolean(el.canActivateAR));
    el.addEventListener("load", check);
    const t = setTimeout(check, 1500);
    return () => {
      el.removeEventListener("load", check);
      clearTimeout(t);
    };
  }, [ready]);

  return (
    <div className={`relative ${className}`}>
      {ready ? (
        <model-viewer
          ref={ref}
          src={src}
          alt={alt}
          ar={showAr}
          ar-modes="webxr scene-viewer quick-look"
          ar-scale="fixed"
          ar-placement={placement}
          camera-controls
          auto-rotate={autoRotate}
          auto-rotate-delay="800"
          rotation-per-second="14deg"
          camera-orbit={orbit}
          max-camera-orbit="auto 92deg auto"
          shadow-intensity="1.1"
          shadow-softness="0.9"
          environment-image="/hdri/apartment_1k.hdr"
          tone-mapping="neutral"
          exposure="0.9"
          interaction-prompt="none"
          touch-action="pan-y"
          style={{ width: "100%", height: "100%", background: "transparent" }}
        >
          {/* varsayılan AR düğmesini gizle; kendi düğmemizi kullanıyoruz */}
          <span slot="ar-button" />
        </model-viewer>
      ) : (
        <div className="grid h-full w-full place-items-center text-xs font-medium tracking-widest text-clay">
          3D MODEL YÜKLENİYOR…
        </div>
      )}

      {showAr && ready && canAr && (
        <button
          type="button"
          className="btn btn-accent btn-sm absolute bottom-4 left-1/2 -translate-x-1/2 shadow-lg shadow-ink/20"
          onClick={() => ref.current?.activateAR?.()}
        >
          <Phone />
          Odanda Gör (AR)
        </button>
      )}
      {showAr && ready && canAr === false && (
        <p className="pointer-events-none absolute bottom-4 left-1/2 flex w-max max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-full bg-cream/90 px-4 py-2 text-center text-[0.72rem] font-medium text-cocoa backdrop-blur">
          <Phone width={14} height={14} />
          AR için bu sayfayı telefonunuzdan açın
        </p>
      )}
    </div>
  );
}
