import { runtimeEnv } from "../../config/runtimeEnv";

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
  return toBool(runtimeEnv.requireOwnerEmailVerification, true);
}

export function isProviderEmailVerificationRequired() {
  return toBool(runtimeEnv.requireProviderEmailVerification, true);
}
