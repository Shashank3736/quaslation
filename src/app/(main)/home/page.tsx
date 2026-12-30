import { ContinueReading } from "@/components/reader/library";
import { getCurrentProfile } from "@/lib/auth/server";
import { PostListServer } from "../../_components/post-list-server";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import React from "react";
import { RecommendedNovels } from "@/components/shared/recommended-novels";

export const revalidate = 3600; // 1 hour

export default async function Home() {
  const owner = (await getCurrentProfile())?.id ?? null;
  return (
    <div className="p-4">
      <div className="mx-auto max-w-7xl"><ContinueReading key={owner} owner={owner} /><RecommendedNovels title="Picked for your next read" /></div>
      {/* Latest Releases Section */}
      <section className="py-16">
        <div className="container px-4 md:px-6">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-bold text-gradient-indigo-violet mb-4">Latest Releases</h2>
            <p className="text-lg text-muted-foreground">
              Stay up to date with our most recent translations. New chapters added regularly!
            </p>
          </div>
          
          <Tabs defaultValue="free" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-8">
              <TabsTrigger value="free">Latest</TabsTrigger>
              <TabsTrigger value="premium">Early access</TabsTrigger>
            </TabsList>
            <TabsContent value="free">
              <PostListServer />
            </TabsContent>
            <TabsContent value="premium">
              <PostListServer premium />
            </TabsContent>
          </Tabs>
        </div>
      </section>
    </div>
  );
}
