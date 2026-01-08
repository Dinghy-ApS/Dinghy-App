// services/servicebook/helpers.js
export function throwIfError(error, msg = "Der skete en fejl") {
  if (!error) return;
  const m = error?.message ? `${msg}: ${error.message}` : msg;
  const e = new Error(m);
  e.original = error;
  throw e;
}
