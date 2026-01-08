// services/auth/helpers.js
import * as Linking from "expo-linking";

export function getRedirectTo(path = "auth/callback") {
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
