import type { Metadata } from "next";
import { Fredoka, Noto_Sans_Thai } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { NavBar } from "@/components/nav-bar";

const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-fredoka",
  display: "swap",
});

// Thai-capable companion to Fredoka. Fredoka has no Thai glyphs, so Thai text
// falls back to this. Listed after Fredoka in the font stack (see tailwind).
const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-thai",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Condo Finder",
  description:
    "Deterministic condominium search — text, filters, map, radius, and transit proximity.",
};

/**
 * Applies the persisted theme/locale before React hydrates to avoid a
 * flash of the wrong theme (FOUC). Reads localStorage set by ThemeProvider.
 */
const noFlashScript = `
(function() {
  try {
    var t = localStorage.getItem('cf.theme');
    if (t === 'dark' || (t === null && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
    }
    var l = localStorage.getItem('cf.locale');
    if (l === 'th' || l === 'en') document.documentElement.lang = l;
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${fredoka.variable} ${notoSansThai.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />
      </head>
      <body className="bg-background font-sans text-foreground antialiased">
        <Providers>
          <NavBar />
          <main className="min-h-screen pt-14">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
