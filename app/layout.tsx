import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import "../frontend/styles/globals.css";
import "../frontend/styles/zora-neon.css";
import { ProgressProvider } from "@/frontend/components/ProgressProvider";
import { SiteServices } from "@/frontend/components/SiteServices";
import { currentSession } from "@/backend/auth/session";
import { isPublicPage, loginNext } from "@/backend/auth/route-access";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: "zora · learn DSA and full stack by building",
    template: "%s · zora",
  },
  description:
    "zora is a game world where beginners learn data structures, algorithms and full stack development by writing real code and checking it against real tests.",
  applicationName: "zora",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/icon.svg" }],
  },
  openGraph: {
    type: "website",
    siteName: "zora",
    title: "zora · learn DSA and full stack by building",
    description: "Quests, a coding studio, Professor Zora mentor, reviews, interviews and a simulated software company. Every reward follows real evidence.",
    url: SITE,
    images: [{ url: "/hero-nexus.jpg", width: 1184, height: 666, alt: "zora learning world" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "zora · learn DSA and full stack by building",
    description: "A learning game with real tests, real reviews and honest evidence.",
    images: ["/hero-nexus.jpg"],
  },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#100810",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Verify the session on the server for every protected page. A cookie alone
  // is not enough: revoked, expired and forged tokens redirect to sign-in.
  const requested = (await headers()).get("x-zora-path");
  if (requested) {
    const target = new URL(requested, "http://zora.local");
    if (!isPublicPage(target.pathname)) {
      const session = await currentSession();
      if (!session) {
        const next = loginNext(target.pathname, target.search);
        redirect(`/login?next=${encodeURIComponent(next)}`);
      }
    }
  }

  return (
    <html lang="en" data-motion="normal" data-contrast="normal">
      <head>
        {/* Only the fonts that paint the first screen load before the CSS asks for them. */}
        <link rel="preload" href="/fonts/plus-jakarta-sans-var.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/inter-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('zora.cookies.v1'))document.documentElement.dataset.cookieSeen='1'}catch(e){}" }} />
      </head>
      <body className="min-h-dvh antialiased">
        <ProgressProvider>{children}</ProgressProvider>
        <SiteServices />
      </body>
    </html>
  );
}
