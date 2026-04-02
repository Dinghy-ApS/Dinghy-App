import { JobSchema } from "../lib/schemas/jobSchema";

describe("JobSchema", () => {
  it("accepts a valid description, future deadline, and location", () => {
    const parsed = JobSchema.parse({
      description: "Motoren starter ikke efter vinteren.",
      deadline: new Date("2026-06-01T10:00:00.000Z"),
      location: { lat: 55.6761, lng: 12.5683, label: "Kobenhavn Havn" },
    });

    expect(parsed.location.label).toBe("Kobenhavn Havn");
  });

  it("rejects descriptions above 2000 characters", () => {
    const result = JobSchema.safeParse({
      description: "a".repeat(2001),
    });

    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toMatch(/2000/);
  });

  it("rejects deadlines in the past", () => {
    const result = JobSchema.safeParse({
      deadline: new Date("2020-01-01T00:00:00.000Z"),
    });

    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toMatch(/fremtidig dato/i);
  });

  it("rejects invalid location payloads", () => {
    const result = JobSchema.safeParse({
      location: { lat: 95, lng: 12.5, label: "" },
    });

    expect(result.success).toBe(false);
    expect(result.error.issues.map((issue) => issue.path.join("."))).toEqual(
      expect.arrayContaining(["location.lat", "location.label"])
    );
  });
});
