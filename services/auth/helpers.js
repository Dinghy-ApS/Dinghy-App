// services/auth/helpers.js
import * as Linking from "expo-linking";

export function getRedirectTo(path = "auth/callback") {
  // Bruger automatisk det scheme der er registreret i den kørende binary
  // (undgår mismatch mellem hardkodet scheme og det faktisk registrerede)
  return Linking.createURL(path);
}

export function throwIfError(error) {
  if (!error) return;
  throw new Error(error.message || String(error));
}

export function cleanStr(v) {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : null;
}
