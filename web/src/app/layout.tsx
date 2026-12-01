import type { Metadata, Viewport } from "next";
import "@fontsource/big-shoulders-display/800";
import "@fontsource/big-shoulders-display/900";
import "@fontsource/big-shoulders-stencil-display/900";
import "@fontsource-variable/schibsted-grotesk";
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
  openGraph: { type: "website", siteName: "Zhapto", images: ["/og.png"] },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Zhapto", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#07090c", colorScheme: "dark" };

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
