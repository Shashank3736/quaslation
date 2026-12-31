// The admin form can save a setting before its secret is deployed.
export function credentialSettingError(kind, name) {
  if (kind === "GEMINI") {
    return name === "GEMINI_API_KEY" ? null : "Gemini requires GEMINI_API_KEY.";
  }
  if (!["GRADIO", "CUSTOM", "OPENAI_COMPATIBLE"].includes(kind)) {
    return "Unsupported translation provider.";
  }
  if (name && !/^TRANSLATION_PROVIDER_[A-Z0-9_]{1,80}$/.test(name)) {
    return "Use a TRANSLATION_PROVIDER_* setting for this adapter or leave it blank.";
  }
  return null;
}

// Validate persisted rows before looking up any environment variable.
export function resolveProviderCredential(kind, name, env) {
  const error = credentialSettingError(kind, name);
  if (error || !name) return { error, secret: undefined };
  const secret = env[name];
  if (!secret) return { error: "The provider credential is not configured on the server.", secret: undefined };
  if (kind === "GRADIO" && !secret.startsWith("hf_")) {
    return { error: "Gradio credentials must be Hugging Face tokens.", secret: undefined };
  }
  return { error: null, secret };
}
