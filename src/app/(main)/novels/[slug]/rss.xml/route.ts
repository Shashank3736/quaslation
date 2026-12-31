import { renderFeed } from "@/lib/public-feed";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return renderFeed(req, (await params).slug);
}
