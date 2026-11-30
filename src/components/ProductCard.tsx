import Image from "next/image";
import Link from "next/link";
import { formatDims, type Product } from "@/lib/products";
import { ArrowRight } from "./icons";

export function ProductCard({
  product,
  priority = false,
  aspect = "aspect-[4/5]",
}: {
  product: Product;
  priority?: boolean;
  aspect?: string;
}) {
  return (
    <Link href={`/urun/${product.slug}`} className="group block">
      <div className={`relative overflow-hidden rounded-[1.75rem] bg-sand ${aspect}`}>
        <Image
          src={product.image_url}
          alt={`${product.name} — ${product.code}`}
          fill
          priority={priority}
          sizes="(min-width: 1024px) 40vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.045]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/35 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        <span className="absolute left-4 top-4 rounded-full bg-cream/90 px-3 py-1.5 text-[0.68rem] font-bold tracking-[0.18em] backdrop-blur">
          {product.code}
        </span>
        <span className="absolute bottom-4 right-4 grid h-12 w-12 translate-y-3 place-items-center rounded-full bg-cream text-ink opacity-0 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">
          <ArrowRight />
        </span>
      </div>
      <div className="mt-5 flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">{product.category}</p>
          <h3 className="display mt-2 text-[1.75rem] leading-tight transition-colors group-hover:text-accent md:text-[1.9rem]">
            {product.name}
          </h3>
        </div>
        <p className="mt-1 shrink-0 text-right text-xs font-medium leading-relaxed text-clay">
          {formatDims(product)}
        </p>
      </div>
    </Link>
  );
}
