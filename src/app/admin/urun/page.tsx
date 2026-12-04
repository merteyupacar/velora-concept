import { Suspense } from "react";
import { UrunFormu } from "@/components/admin/UrunFormu";

export default function AdminUrun() {
  return (
    <Suspense fallback={<p className="text-sm text-clay">Yükleniyor…</p>}>
      <UrunFormu />
    </Suspense>
  );
}
