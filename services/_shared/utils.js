// services/_shared/utils.js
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
  throw normalizeSupabaseError(error, fallbackMsg);
}

export async function toFunctionInvokeError(error, fallbackMsg = "Serverfejl") {
  if (!error) return null;

  const statusRaw = error?.context?.status ?? error?.status ?? null;
  const status = Number.isFinite(Number(statusRaw)) ? Number(statusRaw) : null;

  let retryAfter = null;
  try {
    const headerValue = error?.context?.headers?.get?.("Retry-After");
    retryAfter = Number.isFinite(Number(headerValue)) ? Number(headerValue) : null;
  } catch {}

  let bodyText = "";
  try {
    bodyText = await error?.context?.text?.();
  } catch {}

  let parsed = null;
  try {
    parsed = bodyText ? JSON.parse(bodyText) : null;
  } catch {}

  const e = new Error(
    parsed?.error || parsed?.message || bodyText || error?.message || fallbackMsg
  );
  e.original = error;
  e.status = status;
  e.retryAfter =
    Number.isFinite(Number(parsed?.retryAfter)) ? Number(parsed.retryAfter) : retryAfter;
  return e;
}
