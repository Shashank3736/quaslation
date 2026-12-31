import { notFound } from "next/navigation";
import { RevisionPanel } from "@/app/admin/chapters/edit/[id]/form";
import { getWorkspaceProfile } from "@/lib/auth/server";
import { revisionWorkspace } from "@/lib/db/revisions";

export default async function WorkPage({ params }: { params: Promise<{ novelId: string; chapterId: string }> }) {
  const actor = await getWorkspaceProfile("contributor");
  const route = await params;
  const novelId = Number(route.novelId);
  const chapterId = Number(route.chapterId);
  if (!actor || ![novelId, chapterId].every(id => Number.isInteger(id) && id > 0 && id <= 2147483647)) notFound();
  const workspace = await revisionWorkspace(actor.id, chapterId, novelId);
  if (!workspace) notFound();
  return <div className="px-4 sm:px-6"><RevisionPanel data={workspace} back="/contribute" /></div>;
}
