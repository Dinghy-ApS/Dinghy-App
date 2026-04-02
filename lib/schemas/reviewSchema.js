// lib/schemas/reviewSchema.js
import { z } from "zod";

export const REVIEW_COMMENT_MAX_LENGTH = 1000;

export const ReviewInputSchema = z.object({
  rating: z
    .number({ invalid_type_error: "Vælg en rating mellem 1 og 5" })
    .int("Rating skal være et helt tal mellem 1 og 5")
    .min(1, "Rating skal være mellem 1 og 5")
    .max(5, "Rating skal være mellem 1 og 5"),
  comment: z
    .string()
    .optional()
    .transform((value) => String(value ?? "").trim())
    .refine(
      (value) => value.length <= REVIEW_COMMENT_MAX_LENGTH,
      { message: `Kommentaren er for lang (maks. ${REVIEW_COMMENT_MAX_LENGTH} tegn)` },
    ),
});

export function getFirstReviewValidationError(zodError) {
  return zodError?.issues?.[0]?.message || "Anmeldelsen er ugyldig";
}

