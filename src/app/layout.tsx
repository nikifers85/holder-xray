import type { Metadata } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import Link from "next/link";
import { Attribution } from "@/components/Attribution";
import "./globals.css";

const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jbmono", display: "swap" });

export const metadata: Metadata = {
  title: "Holder X-Ray — wallets aren't people",
  description: "Groups a Solana token's top holders into entities with on-chain evidence and shows who really controls the supply. Data by Coingecko API.",
  metadataBase: new URL(process.env.PUBLIC_URL || "http://localhost:3000"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${grotesk.variable} ${mono.variable}`}>
      <body className="min-h-screen antialiased">
        <header className="border-b border-line bg-ink/80 backdrop-blur sticky top-0 z-20">
          <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span aria-hidden className="inline-block h-3 w-3 rounded-full bg-ray shadow-[0_0_12px_#5ef2d6]" />
              Holder X-Ray
            </Link>
            <div className="ml-auto flex gap-5 text-sm text-mute">
              <Link href="/report" className="hover:text-text">Study</Link>
              <Link href="/bags" className="hover:text-text">My bags</Link>
              <Link href="/method" className="hover:text-text">Method</Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="border-t border-line mt-16">
          <div className="mx-auto max-w-6xl px-4 py-6 flex flex-wrap items-center gap-4 text-xs text-mute">
            <Attribution logo />
            <span>On-chain evidence from Solana RPC. Links show probable common control, not identity.</span>
            <a className="ml-auto underline hover:text-text" href="https://github.com/nikifers85/holder-xray">Source (MIT)</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
