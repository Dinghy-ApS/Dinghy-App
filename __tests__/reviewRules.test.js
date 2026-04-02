import { ReviewInputSchema, REVIEW_COMMENT_MAX_LENGTH } from "../lib/schemas/reviewSchema";
import { getReviewEligibilityFromJob } from "../lib/reviews/reviewRules";

describe("review rules", () => {
  it("allows reviews for the job owner once payment is registered", () => {
    const result = getReviewEligibilityFromJob(
      {
        id: "job-1",
        status: "paid",
        owner_id: "owner-1",
        accepted_provider_id: "provider-1",
      },
      { ownerId: "owner-1", providerId: "provider-1" }
    );

    expect(result.allowed).toBe(true);
    expect(result.code).toBe("eligible");
  });

  it("blocks reviews before payment is registered", () => {
    const result = getReviewEligibilityFromJob(
      {
        id: "job-2",
        status: "completed",
        owner_id: "owner-1",
        accepted_provider_id: "provider-1",
      },
      { ownerId: "owner-1", providerId: "provider-1" }
    );

    expect(result.allowed).toBe(false);
    expect(result.code).toBe("not_ready");
  });

  it("blocks duplicate reviews when a review already exists", () => {
    const result = getReviewEligibilityFromJob(
      {
        id: "job-3",
        status: "paid",
        owner_id: "owner-1",
        accepted_provider_id: "provider-1",
        review_given: true,
      },
      { ownerId: "owner-1", providerId: "provider-1" }
    );

    expect(result.allowed).toBe(false);
    expect(result.code).toBe("already_reviewed");
  });

  it("rejects comments that exceed the max length", () => {
    const result = ReviewInputSchema.safeParse({
      rating: 5,
      comment: "a".repeat(REVIEW_COMMENT_MAX_LENGTH + 1),
    });

    expect(result.success).toBe(false);
  });
});
