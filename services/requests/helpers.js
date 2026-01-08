// services/requests/helpers.js

export function safeArray(x) {
  return Array.isArray(x) ? x : [];
}

export function toNumberOrNull(v) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function toIntOrNull(v) {
  const n = typeof v === "number" ? v : Number.parseInt(String(v), 10);
  return Number.isFinite(n) ? n : null;
}

export function toIsoOrNull(v) {
  if (!v) return null;
  try {
    const d = v instanceof Date ? v : new Date(v);
    const t = d.getTime();
    return Number.isFinite(t) ? d.toISOString() : null;
  } catch {
    return null;
  }
}

export function normalizeSupabaseError(error, fallbackMsg = "Ukendt fejl") {
  if (!error) return null;

  const msg = error?.message || fallbackMsg;
  const e = new Error(msg);

  e.original = error;
  e.code = error?.code;
  e.details = error?.details;
  e.hint = error?.hint;

  return e;
}

export function throwIfError(error, fallbackMsg = "Ukendt fejl") {
  if (!error) return;
  throw normalizeSupabaseError(error, fallbackMsg) || new Error(fallbackMsg);
}

export function toFiniteOrNull(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function moneyOrNull(v) {
  const n = toFiniteOrNull(v);
  if (n === null) return null;
  if (n <= 0) return null; // ✅ 0 og negative ignoreres
  return n;
}

