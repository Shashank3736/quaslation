import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getSafeRedirectPath } from "@/lib/auth/redirect";

const OTP_TYPES: EmailOtpType[] = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
];

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = getSafeRedirectPath(searchParams.get("next"), "/");

  const supabase = await createClient();
  let errorMessage = "";

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) errorMessage = error.message;
  } else if (tokenHash && type && OTP_TYPES.includes(type as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });
    if (error) errorMessage = error.message;
  } else {
    errorMessage = "Missing or invalid authentication callback parameters.";
  }

  if (!errorMessage) {
    return NextResponse.redirect(new URL(next, origin));
  }

  const errorUrl = new URL("/auth/sign-in", origin);
  errorUrl.searchParams.set("error", errorMessage);
  if (next !== "/") errorUrl.searchParams.set("next", next);
  return NextResponse.redirect(errorUrl);
}
