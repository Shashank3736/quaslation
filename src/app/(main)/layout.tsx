import { ReaderSession } from "@/components/reader/session";
import React from "react";
import Navbar from "../_components/navbar";
import GoogleAdsenseWrapper from "@/components/system/google-adsense-wrapper";
import { FooterComponent } from "@/components/footer";
import { getCurrentProfile } from "@/lib/auth/server";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentProfile();

  return (
    <div className="max-w-[1024px] mx-auto flex flex-col min-h-screen bg-pattern dark:bg-vignette">
      <GoogleAdsenseWrapper
        pId={process.env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID || ""}
      />
      <ReaderSession owner={profile?.id ?? null} />
      <Navbar
        user={
          profile
            ? {
                username: profile.username,
                firstName: profile.firstName,
                lastName: profile.lastName,
                email: profile.email,
                role: profile.role,
              }
            : null
        }
      />
      <main className="grow min-w-0 mx-4 [overflow-wrap:anywhere] [&_.brutal-touch-target]:max-w-full [&_.brutal-touch-target]:whitespace-normal [&_.brutal-touch-target]:h-auto [&_.brutal-touch-target]:min-h-11">{children}</main>
      <FooterComponent />
    </div>
  );
}
