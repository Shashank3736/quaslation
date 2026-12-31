import type { Metadata } from "next";
import { AR_One_Sans, Manrope, Newsreader } from "next/font/google";
import "./_css/globals.css";
import { ThemeProvider } from "@/components/system/theme-provider";
import { Toaster } from "@/components/ui/toaster";
import { Analytics } from "@vercel/analytics/react";
import GoogleAnalyticsWrapper from "@/components/system/google-analytics-wrapper";
import NextTopLoader from "nextjs-toploader";
import { SITE_FAVICON, SITE_LOGO } from "@/lib/brand.mjs";

const inter = AR_One_Sans({ subsets: ["latin"] });
const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});
const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Quaslation - Quality translation of asian web novels.",
    template: "%s | Quaslation",
  },
  description:
    "Discover the best fan translations of Asian web novels. Immerse yourself in captivating stories from across Asia.",
  icons: {
    icon: { url: SITE_FAVICON, type: "image/svg+xml", sizes: "any" },
    apple: SITE_LOGO,
  },
  alternates: {
    canonical: "/",
    types: {
      "application/rss+xml": "/rss.xml",
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta
          name="google-site-verification"
          content="svaU0xF5ivT3-P7QtnP9EpUKJ1rz5kXJeP0n3QwrlXk"
        />
      </head>
      <body className={`${inter.className} ${manrope.variable} ${newsreader.variable} bg-[#FBF8F3] text-[#1D1A24] dark:bg-[#111015] dark:text-[#F3EFE7]`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          enableColorScheme
          storageKey="quaslation-theme"
        >
          <NextTopLoader color="#7C3AED" />
          {children}
          <Toaster />
        </ThemeProvider>
        <GoogleAnalyticsWrapper
          gaId={process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID || ""}
        />
        <Analytics />
      </body>
    </html>
  );
}
