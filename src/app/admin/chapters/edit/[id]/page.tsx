import { notFound } from "next/navigation";
import { requireAdminProfile } from "@/lib/auth/server";
import { revisionWorkspace } from "@/lib/db/revisions";
import { RevisionPanel } from "./form";

export default async function EditChapter({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminProfile();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) notFound();
  const workspace = await revisionWorkspace(admin.id, id);
  if (!workspace) notFound();
  return <RevisionPanel data={workspace} back={`/admin/chapters/${workspace.novelId}`} />;
}
