// lib/schemas/paymentSchema.js
//
// Validates computed payment amounts on the client side before calling the Edge
// Function, and mirrors the same logic in the Edge Function (create-payment-intent)
// which uses the Deno/esm.sh version of Zod.
//
// Stripe minimum charge for DKK is 50 øre (0.50 kr).
import { z } from "zod";

export const PaymentSchema = z.object({
  // Total amount the customer is charged, in minor units (øre).
  amountMinor: z
    .number()
    .int("Beløb skal være et heltal i øre")
    .min(50, "Beløb skal mindst være 50 øre (Stripes minimum)"),

  // Platform fee, in minor units.
  serviceFeeMinor: z
    .number()
    .int("Servicegebyr skal være et heltal i øre")
    .min(0, "Servicegebyr kan ikke være negativt"),

  // Net amount the provider receives, in minor units.
  jobPriceMinor: z
    .number()
    .int("Jobpris skal være et heltal i øre")
    .positive("Jobpris skal være positiv"),

  // ISO 4217 currency code — only DKK is supported.
  currency: z.literal("dkk"),

  // Stripe Connect account ID for the provider.
  stripeAccountId: z
    .string()
    .regex(/^acct_/, "Ugyldig Stripe Connect-konto (skal starte med acct_)"),
});
