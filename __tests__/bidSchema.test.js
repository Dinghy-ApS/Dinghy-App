import { BidSchema, extractZodErrors } from "../lib/schemas/bidSchema";

describe("BidSchema", () => {
  it("accepts and normalizes a fixed-price bid", () => {
    const parsed = BidSchema.parse({
      priceType: "fixed",
      fixedPrice: "250,50",
      transportCost: "",
      materialsCost: "49,95",
      message: "Jeg kan tage den i denne uge.",
    });

    expect(parsed.fixedPrice).toBe("250.50");
    expect(parsed.materialsCost).toBe("49.95");
  });

  it("rejects invalid fixed-price amounts", () => {
    const result = BidSchema.safeParse({
      priceType: "fixed",
      fixedPrice: "0",
      transportCost: "",
      materialsCost: "",
      message: "",
    });

    expect(result.success).toBe(false);
    expect(extractZodErrors(result.error)).toEqual({
      fixedPrice: "Fast pris skal være et positivt tal",
    });
  });

  it("rejects hourly bids without a positive hour estimate", () => {
    const result = BidSchema.safeParse({
      priceType: "hourly",
      hourlyRate: "850",
      estimatedHours: "0",
      transportCost: "",
      materialsCost: "",
      message: "",
    });

    expect(result.success).toBe(false);
    expect(extractZodErrors(result.error)).toEqual({
      estimatedHours: "Antal timer skal være et positivt tal",
    });
  });

  it("rejects amounts with more than 2 decimals", () => {
    const result = BidSchema.safeParse({
      priceType: "fixed",
      fixedPrice: "199.999",
      transportCost: "",
      materialsCost: "",
      message: "",
    });

    expect(result.success).toBe(false);
    expect(extractZodErrors(result.error)).toEqual({
      fixedPrice: "Fast pris må maks. have 2 decimaler",
    });
  });
});
