import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/sign-in-form";
import { getSafeRedirectPath } from "@/lib/auth/redirect";
import { getCurrentUser } from "@/lib/auth/server";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath = getSafeRedirectPath(params.next, "/");

  const user = await getCurrentUser();
  if (user) redirect(nextPath);

  return (
    <SignInForm
      nextPath={nextPath}
      initialError={typeof params.error === "string" ? params.error : undefined}
    />
  );
}
