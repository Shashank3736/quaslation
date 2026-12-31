import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { getCurrentUser } from "@/lib/auth/server";

export default async function ResetPasswordPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AuthCard
        title="Reset link required"
        description="This password reset link is invalid or has expired."
      >
        <Link
          href="/auth/forgot-password"
          className="font-semibold underline underline-offset-4"
        >
          Request a new reset link
        </Link>
      </AuthCard>
    );
  }

  return <ResetPasswordForm />;
}
