import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { getSafeRedirectPath } from "@/lib/auth/redirect";
import { getCurrentUser } from "@/lib/auth/server";

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = getSafeRedirectPath(params.next, "/");

  const user = await getCurrentUser();
  if (user) redirect(nextPath);

  return <SignUpForm nextPath={nextPath} />;
}
