import {
  normalizeWeights,
  bayesianRating,
  distanceScore,
  priceScore,
  computeMechanicRecommendation,
} from "../scoringModel";

describe("recommendation scoring model", () => {
  test("normalizeWeights keeps sum at 1", () => {
    const w = normalizeWeights({ rating: 70, price: 20, distance: 10 });
    expect(Number((w.rating + w.price + w.distance).toFixed(5))).toBe(1);
    expect(w.rating).toBeGreaterThan(w.price);
  });

  test("bayesian rating shrinks low-review outliers", () => {
    const oneReview = bayesianRating(5, 1, 4.2, 10);
    const manyReviews = bayesianRating(4.8, 60, 4.2, 10);
    expect(oneReview).toBeLessThan(manyReviews);
  });

  test("rating mode: low raw rating is not heavily inflated by shrinkage", () => {
    const rec = computeMechanicRecommendation(
      {
        id: "x",
        price: 1000,
        distanceKm: 10,
        provider: { avgRating: 3.5, reviewCount: 4 },
      },
      {
        weights: { rating: 100, price: 0, distance: 0 },
        benchmark: { median: 1000, sampleSize: 20 },
        maxDistanceKm: 30,
      }
    );

    expect(rec.shortReason.includes("4.0★")).toBe(false);
  });

  test("distance score drops sharply over max distance", () => {
    const inside = distanceScore(12, 30);
    const nearLimit = distanceScore(29, 30);
    const overLimit = distanceScore(36, 30);
    expect(inside).toBeGreaterThan(nearLimit);
    expect(nearLimit).toBeGreaterThan(overLimit);
  });

  test("price score prefers lower-than-benchmark", () => {
    const cheap = priceScore(900, 1000);
    const expensive = priceScore(1200, 1000);
    expect(cheap).toBeGreaterThan(expensive);
  });

  test("sanity ordering ranks stronger mechanic first", () => {
    const context = {
      weights: { rating: 50, price: 30, distance: 20 },
      benchmark: { median: 1000, sampleSize: 30 },
      maxDistanceKm: 30,
      globalRatingMean: 4.2,
    };

    const strong = computeMechanicRecommendation(
      {
        id: "a",
        price: 980,
        distanceKm: 12,
        relevantCompletedJobs: 25,
        provider: { avgRating: 4.8, reviewCount: 48, acceptRate: 0.92, lastActiveDays: 1 },
      },
      context
    );

    const weak = computeMechanicRecommendation(
      {
        id: "b",
        price: 1220,
        distanceKm: 34,
        relevantCompletedJobs: 2,
        provider: { avgRating: 4.6, reviewCount: 2, acceptRate: 0.4, lastActiveDays: 19 },
      },
      context
    );

    expect(strong.score).toBeGreaterThan(weak.score);
  });

  test("price at 0% removes price impact from total score", () => {
    const ctx = {
      weights: { rating: 100, price: 0, distance: 0 },
      benchmark: { median: 1000, sampleSize: 20 },
      maxDistanceKm: 30,
      globalRatingMean: 4.2,
    };

    const cheapLowRated = computeMechanicRecommendation(
      {
        id: "cheap",
        price: 100,
        distanceKm: 5,
        provider: { avgRating: 3.6, reviewCount: 12 },
      },
      ctx
    );

    const expensiveHighRated = computeMechanicRecommendation(
      {
        id: "exp",
        price: 5000,
        distanceKm: 5,
        provider: { avgRating: 4.8, reviewCount: 24 },
      },
      ctx
    );

    expect(expensiveHighRated.score).toBeGreaterThan(cheapLowRated.score);
  });
});
