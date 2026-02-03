// services/auth/helpers.js
import * as Linking from "expo-linking";

const APP_SCHEME = "harborhub"; // hold den 100% stabil til Supabase callbacks

export function getRedirectTo(path = "auth/callback") {
  // Tving stabilt format: harborhub://auth/...
  return Linking.createURL(path, { scheme: APP_SCHEME });
}

export function throwIfError(error) {
  if (!error) return;
  throw new Error(error.message || String(error));
}

export function cleanStr(v) {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : null;
}
