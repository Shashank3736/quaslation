import { Button } from "@/components/ui/button";
import { setNovelFollow } from "@/lib/actions/follows";

export function FollowNovelButton({
  novelId,
  slug,
  following,
  label,
}: {
  novelId: number;
  slug: string;
  following: boolean;
  label?: string;
}) {
  return <form action={setNovelFollow}>
    <input type="hidden" name="novelId" value={novelId} />
    <input type="hidden" name="slug" value={slug} />
    <Button type="submit" variant={following ? "editorialOutline" : "editorial"} name="intent"
      value={following ? "unfollow" : "follow"} aria-label={`${following ? "Unfollow" : "Follow"} ${label ?? "novel"}`} aria-pressed={following}>
      {following ? "Following" : "Follow novel"}
    </Button>
  </form>;
}
