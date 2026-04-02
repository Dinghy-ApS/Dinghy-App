// lib/schemas/jobSchema.js
//
// Validates the service request creation form.
// Note: most fields (service type, transport mode, boat) are controlled via
// dropdowns/pickers and do not require free-text validation. This schema covers
// the free-text and structured fields that users type directly.
import { z } from "zod";

export const JobSchema = z.object({
  // Optional description / notes from the boat owner.
  description: z
    .string()
    .max(2000, "Beskrivelse er for lang (maks. 2000 tegn)")
    .optional(),

  // Deadline — must be in the future when provided.
  deadline: z
    .date()
    .min(new Date(), "Fristen skal være en fremtidig dato")
    .optional()
    .nullable(),

  // Pickup/delivery location when required by transport mode.
  location: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      label: z.string().min(1, "Vælg en adresse"),
    })
    .optional(),
});
