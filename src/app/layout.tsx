import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Newsreader, Spline_Sans_Mono } from "next/font/google";
import Link from "next/link";
import { Foot } from "@/components/foot";
import { Mark } from "@/components/mark";
import site from "@/lib/site.json";
import "./globals.css";

// Newsreader for headings. Hanken Grotesk for everything read or compared: its figures share one width,
// so amounts line up, and it draws names like Adébáyọ̀ whole. The mono is for full addresses only.
const slab = Newsreader({ subsets: ["latin"], axes: ["opsz"], variable: "--font-slab-face" });
const text = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-text-face" });
const code = Spline_Sans_Mono({ subsets: ["latin"], variable: "--font-code-face", preload: false });

const host = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const origin = host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`;

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: { default: `${site.name}: ${site.thesis}`, template: `%s · ${site.name}` },
  description: site.lede,
  openGraph: { title: `${site.name}: ${site.thesis}`, description: site.lede, type: "website" },
  twitter: { card: "summary_large_image", title: `${site.name}: ${site.thesis}`, description: site.lede },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: site.themeColor };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${slab.variable} ${text.variable} ${code.variable}`}>
      <body>
        <a href="#main" className="skip">Skip to the page</a>
        <header className="page bar">
          <Link href="/" className="brand"><Mark />{site.name}</Link>
          <nav aria-label="Main">
            <Link href="/find">Find the payer</Link>
            <Link href="/pay">Pay people</Link>
          </nav>
        </header>
        {children}
        <Foot />
      </body>
    </html>
  );
}
