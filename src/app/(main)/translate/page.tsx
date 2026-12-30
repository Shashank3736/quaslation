import { redirect } from "next/navigation";

export default async function TranslatePage() {
  redirect("/admin/providers");
}
