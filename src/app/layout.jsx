import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SITE_CONFIG } from "@/config/site-config";
import { ThemeProvider } from "@/components/theme-provider";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { OG_IMAGE } from "@/lib/seo";
import { Suspense } from "react";
import NavigationLoader from "@/components/ui/NavigationLoader";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata = {
  metadataBase: new URL(SITE_CONFIG.url),
  title: {
    default: `${SITE_CONFIG.name} | Free Client-Side PDF Editor & Toolkit`,
    template: `%s | ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.description,
  icons: {
    // PNG first: Google Search does not accept SVG favicons, so the exact
    // logo must be declared as a square PNG larger than 48x48.
    icon: [
      { url: "/icon", type: "image/png", sizes: "192x192" },
      { url: "/logo.svg", type: "image/svg+xml", sizes: "any" },
    ],
    shortcut: [{ url: "/icon", type: "image/png", sizes: "192x192" }],
    apple: [{ url: "/apple-icon", type: "image/png", sizes: "180x180" }],
  },
  authors: [{ name: SITE_CONFIG.author }],
  creator: SITE_CONFIG.author,
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_CONFIG.url,
    siteName: SITE_CONFIG.name,
    title: `${SITE_CONFIG.name} | Free Client-Side PDF Editor & Toolkit`,
    description: SITE_CONFIG.description,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_CONFIG.name} | Free Client-Side PDF Editor & Toolkit`,
    description: SITE_CONFIG.description,
    images: [OG_IMAGE.url],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  verification: {
    google: "wO6fsrP9LMP6dfH2wIbU3wBLUur4Y8lJ_4SlSxcX9Hw",
    other: {
      "msvalidate.01": "26B14876AA547DD45F35C5F47798E6B7",
      "google-adsense-account": "ca-pub-9485659382351057",
    },
  },
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f04a38" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1e3a" },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9485659382351057"
          crossOrigin="anonymous"
        />
        {/* Google Analytics (GA4) for DocuPulce. Measurement ID G-F4QRVYN7P8,
            Google tag GTM-KJCHX4CZ. Counts visits and traffic sources only.
            Document contents are never sent: tools run locally in the browser. */}
        <script
          async
          src="https://www.googletagmanager.com/gtag/js?id=G-F4QRVYN7P8"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', 'G-F4QRVYN7P8');`,
          }}
        />
      </head>
      <body suppressHydrationWarning className="font-sans antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink"
        >
          Skip to content
        </a>
        <ThemeProvider>
          <Suspense fallback={null}>
            <NavigationLoader />
          </Suspense>
          <Navbar />
          <main id="main-content" className="min-h-screen bg-app text-ink">{children}</main>
          <Footer />
        </ThemeProvider>
      </body>
    </html>
  );
}

