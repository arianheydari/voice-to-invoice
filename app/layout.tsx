import type { Metadata } from "next";
import { Geist, Space_Grotesk, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Voice to Invoice",
  description:
    "Speak an invoice, review the draft, download a watermarked, locked PDF.",
};

function SignalMark() {
  // The signature motif: a voice signal, in miniature.
  const bars = [6, 12, 20, 11, 16, 8, 14];
  return (
    <span
      aria-hidden
      className="flex h-6 items-end gap-[3px] text-accent"
    >
      {bars.map((h, i) => (
        <span
          key={i}
          className="w-[3px] rounded-full bg-current"
          style={{ height: `${h}px`, opacity: 0.55 + (h / 20) * 0.45 }}
        />
      ))}
    </span>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${spaceGrotesk.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <header className="sticky top-0 z-20 border-b border-line/80 bg-paper/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
            <a href="/" className="flex items-center gap-2.5">
              <SignalMark />
              <span className="font-display text-[15px] font-semibold tracking-tight text-ink">
                Voice<span className="mx-0.5 text-accent">→</span>Invoice
              </span>
            </a>
            <span className="eyebrow hidden sm:block">
              speak · review · send
            </span>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
