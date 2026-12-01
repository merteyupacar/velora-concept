import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Asistan } from "@/components/Asistan";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Velora Concept — Mobilyayı önce evinizde görün",
    template: "%s · Velora Concept",
  },
  description:
    "Velora Concept mobilyalarını gerçek ölçüleriyle kendi odanıza yerleştirin: artırılmış gerçeklik, 3D oda taraması veya tek bir fotoğrafla.",
  openGraph: {
    title: "Velora Concept — Mobilyayı önce evinizde görün",
    description:
      "Mobilyalarımızı gerçek ölçüleriyle kendi odanıza yerleştirin: AR, 3D tarama veya fotoğrafla.",
    images: ["/images/products/arden-main.jpg"],
    locale: "tr_TR",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#f8f1e7",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${cormorant.variable} ${manrope.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
        <Asistan />
      </body>
    </html>
  );
}
