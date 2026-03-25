// utils/errorMessages.js
// Converts technical database/network errors into user-friendly Danish messages.

const TECHNICAL_PATTERNS = [
  // PostgreSQL constraint errors
  { pattern: /violates not-null constraint/i, message: "Noget gik galt — prøv igen eller kontakt support." },
  { pattern: /violates foreign key constraint/i, message: "Noget gik galt — prøv igen eller kontakt support." },
  { pattern: /violates unique constraint/i, message: "Der findes allerede en post med de samme oplysninger." },
  { pattern: /duplicate key value/i, message: "Der findes allerede en post med de samme oplysninger." },
  { pattern: /null value in column/i, message: "Noget gik galt — prøv igen eller kontakt support." },
  // Network / auth
  { pattern: /jwt expired/i, message: "Din session er udløbet — log ind igen." },
  { pattern: /invalid jwt/i, message: "Din session er ugyldig — log ind igen." },
  { pattern: /fetch failed/i, message: "Ingen forbindelse — tjek din internetforbindelse og prøv igen." },
  { pattern: /network request failed/i, message: "Ingen forbindelse — tjek din internetforbindelse og prøv igen." },
  { pattern: /failed to fetch/i, message: "Ingen forbindelse — tjek din internetforbindelse og prøv igen." },
  // Generic Supabase/Postgres
  { pattern: /pgrst/i, message: "Noget gik galt — prøv igen eller kontakt support." },
  { pattern: /relation ".+" does not exist/i, message: "Noget gik galt — prøv igen eller kontakt support." },
  { pattern: /syntax error/i, message: "Noget gik galt — prøv igen eller kontakt support." },
];

/**
 * Returns a user-friendly Danish error message.
 * If the error looks technical, returns a generic fallback.
 * @param {any} error - Error object or string
 * @param {string} fallback - Default message if nothing matches
 */
export function friendlyError(error, fallback = "Noget gik galt — prøv igen.") {
  const msg = typeof error === "string" ? error : error?.message || "";
  if (!msg) return fallback;

  for (const { pattern, message } of TECHNICAL_PATTERNS) {
    if (pattern.test(msg)) return message;
  }

  // If the message looks like a technical string (contains SQL keywords, brackets, etc.), hide it
  if (/\b(column|relation|constraint|violates|syntax|rpc|pgrst|supabase|postgres|null value)\b/i.test(msg)) {
    return fallback;
  }

  return msg;
}
