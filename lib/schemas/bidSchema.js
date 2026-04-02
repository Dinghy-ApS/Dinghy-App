// lib/schemas/bidSchema.js
import { z } from "zod";

// Normalises a Danish/international decimal string before validation.
// Replaces comma with dot and trims whitespace.
const normDkk = (v) => String(v ?? "").replace(",", ".").trim();

// Required positive DKK amount as a string input.
// Accepts "250", "250.50", "250,50" — returns string (forms handle own Number conversion).
function dkkAmountReq(label) {
  return z
    .string()
    .transform(normDkk)
    .refine((v) => v.length > 0, { message: `${label} er påkrævet` })
    .refine(
      (v) => Number.isFinite(Number(v)) && Number(v) > 0,
      { message: `${label} skal være et positivt tal` },
    )
    .refine((v) => Number(v) <= 1_000_000, {
      message: `${label} kan maks. være 1.000.000 kr`,
    })
    .refine((v) => (v.split(".")[1] ?? "").length <= 2, {
      message: `${label} må maks. have 2 decimaler`,
    });
}

// Optional DKK amount — empty string / undefined is allowed.
function dkkAmountOpt(label) {
  return z
    .string()
    .optional()
    .transform((v) => {
      const n = normDkk(v ?? "");
      return n === "" ? "" : n;
    })
    .refine(
      (v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= 0),
      { message: `${label} skal være et positivt tal` },
    )
    .refine((v) => v === "" || Number(v) <= 100_000, {
      message: `${label} kan maks. være 100.000 kr`,
    })
    .refine((v) => v === "" || (v.split(".")[1] ?? "").length <= 2, {
      message: `${label} må maks. have 2 decimaler`,
    });
}

// Positive decimal (hours). Allows fractional hours (0.25 – 999).
function positiveDecimal(label) {
  return z
    .string()
    .transform(normDkk)
    .refine((v) => v.length > 0, { message: `${label} er påkrævet` })
    .refine(
      (v) => Number.isFinite(Number(v)) && Number(v) > 0,
      { message: `${label} skal være et positivt tal` },
    )
    .refine((v) => Number(v) <= 999, {
      message: `${label} kan maks. være 999`,
    });
}

const sharedAddons = {
  transportCost: dkkAmountOpt("Transport-tillæg"),
  materialsCost: dkkAmountOpt("Materialer"),
  message: z.string().max(2000, "Besked er for lang (maks. 2000 tegn)").optional(),
};

const BidFixedSchema = z.object({
  priceType: z.literal("fixed"),
  fixedPrice: dkkAmountReq("Fast pris"),
  ...sharedAddons,
});

const BidHourlySchema = z.object({
  priceType: z.literal("hourly"),
  hourlyRate: dkkAmountReq("Timepris"),
  estimatedHours: positiveDecimal("Antal timer"),
  ...sharedAddons,
});

export const BidSchema = z.discriminatedUnion("priceType", [
  BidFixedSchema,
  BidHourlySchema,
]);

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
