import Constants from "expo-constants";

function toBool(v) {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v === 1;
  if (typeof v === "string") {
    const x = v.trim().toLowerCase();
    return x === "1" || x === "true" || x === "yes" || x === "on";
  }
  return false;
}

export function isOwnerEmailVerificationRequired() {
  const extra = Constants.expoConfig?.extra ?? {};
  const raw =
    extra.EXPO_PUBLIC_REQUIRE_OWNER_EMAIL_VERIFICATION ??
    process.env.EXPO_PUBLIC_REQUIRE_OWNER_EMAIL_VERIFICATION ??
    "true";
  return toBool(raw);
}

export function isProviderEmailVerificationRequired() {
  const extra = Constants.expoConfig?.extra ?? {};
  const raw =
    extra.EXPO_PUBLIC_REQUIRE_PROVIDER_EMAIL_VERIFICATION ??
    process.env.EXPO_PUBLIC_REQUIRE_PROVIDER_EMAIL_VERIFICATION ??
    "true";
  return toBool(raw);
}
