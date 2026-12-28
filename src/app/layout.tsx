import type { Metadata } from "next";
import { AR_One_Sans } from "next/font/google";
import "./_css/globals.css";
import { ThemeProvider } from "@/components/system/theme-provider";
import { Toaster } from "@/components/ui/toaster";
import { Analytics } from "@vercel/analytics/react";
import GoogleAnalyticsWrapper from "@/components/system/google-analytics-wrapper";
import NextTopLoader from "nextjs-toploader";

const inter = AR_One_Sans({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Quaslation - Quality translation of asian web novels.",
    template: "%s | Quaslation",
  },
  description:
    "Discover the best fan translations of Asian web novels. Immerse yourself in captivating stories from across Asia.",
  icons: {
    icon: "/icon.jpg",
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
      <body className={inter.className}>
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
