import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-5 text-center">
      <p className="eyebrow">404</p>
      <h1 className="display mt-4 text-6xl">Bu sayfayı bulamadık.</h1>
      <p className="mt-4 text-cocoa/80">Aradığınız ürün ya da sayfa taşınmış olabilir.</p>
      <Link href="/koleksiyon" className="btn btn-primary mt-8">Koleksiyona Dön</Link>
    </div>
  );
}
