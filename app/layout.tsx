import type { Metadata } from "next";
import { Inter, Lora } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";

// Fuentes auto-hospedadas por Next (antes venían por @import desde Google CDN,
// lo que añadía ~300-500 ms de TTFB + riesgo de FOUT). next/font las sirve desde
// el propio dominio, con preload y `display: swap` para Core Web Vitals óptimos.
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-inter",
});
const lora = Lora({
  subsets: ["latin"],
  weight: ["400", "600"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-lora",
});
import Footer from "@/components/Footer";
import AsistenteChat from "@/components/AsistenteChat";
import JsonLd from "@/components/JsonLd";
import { BASE_URL, DEFAULT_DESCRIPTION, SITE_NAME } from "@/lib/seo";
import { perfilesSameAs } from "@/lib/autor";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: DEFAULT_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: SITE_NAME,
    images: [
      {
        url: "/og-image-rauldubon.png",
        width: 1200,
        height: 630,
        alt: "Raúl Dubón — Divulgación académica",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    images: ["/og-image-rauldubon.png"],
  },
};

const personaJsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: SITE_NAME,
  url: BASE_URL,
  description: DEFAULT_DESCRIPTION,
  jobTitle: "Investigador en ciencias sociales",
  sameAs: perfilesSameAs(),
  knowsAbout: [
    "Sociología",
    "Ciencias sociales",
    "América Latina",
    "Historia",
    "Análisis político",
  ],
};

const sitioJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: BASE_URL,
  description: DEFAULT_DESCRIPTION,
  inLanguage: "es",
  author: { "@type": "Person", name: SITE_NAME, url: BASE_URL },
};

const organizacionJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE_NAME,
  url: BASE_URL,
  logo: `${BASE_URL}/og-image-rauldubon.png`,
  description: DEFAULT_DESCRIPTION,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${inter.variable} ${lora.variable}`}>
      <body className="min-h-screen flex flex-col">
        <JsonLd data={[personaJsonLd, sitioJsonLd, organizacionJsonLd]} />
        {/* Primer elemento enfocable: permite saltar el menú con el teclado. */}
        <a
          href="#contenido"
          className="visually-hidden fixed top-2 left-2 z-[60] rounded-sm bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
        >
          Saltar al contenido
        </a>
        <Header />
        <main id="contenido" className="flex-1">{children}</main>
        <Footer />
        <AsistenteChat />
      </body>
    </html>
  );
}
