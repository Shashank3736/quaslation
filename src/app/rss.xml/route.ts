import { renderFeed } from "@/lib/public-feed";

export async function GET(req: Request) {
  return renderFeed(req);
}
