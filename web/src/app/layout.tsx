import type { Metadata, Viewport } from "next";
import "@fontsource-variable/anybody/wdth";
import "@fontsource-variable/familjen-grotesk";
import "@fontsource-variable/martian-mono";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { RegisterSW } from "@/components/RegisterSW";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://zhapto.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Zhapto · Dark-pattern scanner for Indian checkouts", template: "%s · Zhapto" },
  description:
    "Zhapto checks Indian quick-commerce, ed-tech and ticketing checkouts against the 13 dark patterns in the CCPA 2023 guidelines and shows the drip between the first price and the final bill.",
  openGraph: { type: "website", siteName: "Zhapto", images: [{ url: "/share-card.png", width: 1200, height: 630, alt: "Zhapto: the price is an optical illusion. ₹170 on the card, ₹255 at payment." }] },
  twitter: { card: "summary_large_image", images: ["/share-card.png"] },
  icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Zhapto", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#0b0b0c", colorScheme: "light" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <Nav />
        <main id="main">{children}</main>
        <Footer />
        <RegisterSW />
      </body>
    </html>
  );
}
