import type { Metadata } from "next";
import { ContinueReading } from "@/components/reader/library";
import { getCurrentProfile } from "@/lib/auth/server";
import { PostListServer } from "../../_components/post-list-server";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { RecommendedNovels } from "@/components/shared/recommended-novels";

export const revalidate = 3600; // 1 hour

export const metadata: Metadata = {
  title: "Latest releases",
  description: "Read recently published public chapters and upcoming early-access unlocks from Quaslation.",
};

export default async function Home() {
  const owner = (await getCurrentProfile())?.id ?? null;

  return (
    <div className="flex-1 bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] selection:bg-[#DCE7FF] selection:text-[#15245A] dark:bg-[#111015] dark:text-[#F3EFE7] dark:selection:bg-[#2B3A66] dark:selection:text-[#EEF2FF]">
      <ContinueReading key={owner} owner={owner} variant="editorial" limit={2} />
      <RecommendedNovels title="Picked for your next read" variant="editorial" limit={4} />

      <section aria-labelledby="latest-releases-heading">
        <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <Tabs defaultValue="free" className="w-full">
            <div className="flex flex-col gap-6 border-b border-[#E7E0D6] pb-6 dark:border-[#272531] md:flex-row md:items-end md:justify-between">
              <div className="max-w-xl">
                <h1
                  id="latest-releases-heading"
                  className="text-balance font-[family-name:var(--font-newsreader)] text-[2.25rem] font-medium leading-tight tracking-[-0.03em] sm:text-4xl"
                >
                  Latest Releases
                </h1>
                <p className="mt-2 text-pretty text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7] sm:text-base">
                  Stay up to date with our most recent translations. New chapters added regularly.
                </p>
              </div>

              <TabsList
                variant="editorial"
                aria-label="Release tiers"
                className="w-full justify-start self-start sm:w-auto md:self-auto"
              >
                <TabsTrigger value="free" variant="editorial" className="flex-1 sm:flex-none">
                  Latest
                </TabsTrigger>
                <TabsTrigger value="premium" variant="editorial" className="flex-1 sm:flex-none">
                  Early access
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="free" variant="editorial">
              <PostListServer />
            </TabsContent>
            <TabsContent value="premium" variant="editorial">
              <PostListServer premium />
            </TabsContent>
          </Tabs>
        </div>
      </section>
    </div>
  );
}
