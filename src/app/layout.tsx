import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Home Energy Dashboard — for Octopus Energy",
  description:
    "Plain-English electricity and gas costs, smart energy rings, and UK Ofgem benchmarks for Octopus Energy.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('octopus_theme_v1');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}else if(window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.dataset.theme='dark';}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)] font-sans transition-colors">
        {children}
      </body>
    </html>
  );
}
