// services/requests/helpers.js

export function safeArray(x) {
  return Array.isArray(x) ? x : [];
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
