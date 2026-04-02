// lib/schemas/userProfileSchema.js
import { z } from "zod";

// Danish phone: 8 digits, optionally prefixed with +45 or 0045.
// Strips spaces, dashes, parens before checking.
const danishPhone = z
  .string()
  .transform((v) => v.replace(/[\s\-().]/g, ""))
  .refine((v) => v.length > 0, { message: "Telefonnummer er påkrævet" })
  .refine(
    (v) => /^(\+45|0045)?[2-9]\d{7}$/.test(v),
    { message: "Ugyldigt telefonnummer (DK format: 8 cifre, starter med 2-9)" },
  );

export const UserProfileSchema = z.object({
  fullName: z
    .string()
    .min(2, "Navn skal mindst have 2 tegn")
    .max(100, "Navn er for langt (maks. 100 tegn)"),
  phone: danishPhone,
});

// 8-digit Danish CVR number (required when provided).
const cvrNumber = z
  .string()
  .optional()
  .refine(
    (v) => !v || v.trim() === "" || /^\d{8}$/.test(v.trim()),
    { message: "CVR-nummer skal have præcis 8 cifre" },
  );

export const ProviderProfileSchema = UserProfileSchema.extend({
  companyName: z
    .string()
    .max(200, "Firmanavn er for langt (maks. 200 tegn)")
    .optional(),
  vatNumber: cvrNumber,
});

// Extract the first error per field path from a ZodError.
export function extractZodErrors(zodError) {
  const errors = {};
  for (const issue of zodError.issues) {
    const field = issue.path[0];
    if (field !== undefined && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return errors;
}
