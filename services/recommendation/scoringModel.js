function clamp(n, min = 0, max = 1) {
  return Math.max(min, Math.min(max, Number(n)));
}

function safeNum(v, fallback = null) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function median(arr) {
  const nums = (arr || [])
    .filter((x) => Number.isFinite(Number(x)))
    .map(Number)
    .sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function percentile(arr, p = 0.75) {
  const nums = (arr || [])
    .filter((x) => Number.isFinite(Number(x)))
    .map(Number)
    .sort((a, b) => a - b);
  if (!nums.length) return null;
  const idx = Math.min(nums.length - 1, Math.max(0, Math.round((nums.length - 1) * p)));
  return nums[idx];
}

function normalizeWeights(weights = {}) {
  const raw = {
    rating: Math.max(0, Number(weights.rating ?? 50)),
    price: Math.max(0, Number(weights.price ?? 30)),
    distance: Math.max(0, Number(weights.distance ?? 20)),
  };
  const sum = raw.rating + raw.price + raw.distance;
  if (sum <= 0) return { rating: 0.5, price: 0.3, distance: 0.2 };
  return {
    rating: raw.rating / sum,
    price: raw.price / sum,
    distance: raw.distance / sum,
  };
}

function bayesianRating(rating, reviewCount, globalMean = 4.2, m = 10) {
  const R = clamp((safeNum(rating, 0) || 0) / 5, 0, 1) * 5;
  const v = Math.max(0, safeNum(reviewCount, 0) || 0);
  const C = clamp(globalMean / 5, 0, 1) * 5;
  return (v / (v + m)) * R + (m / (v + m)) * C;
}

function confidenceScore(reviewCount) {
  const n = Math.max(0, safeNum(reviewCount, 0) || 0);
  return clamp(Math.log1p(n) / Math.log1p(100), 0, 1);
}

function distanceScore(distanceKm, maxDistanceKm = 30) {
  const d = safeNum(distanceKm, null);
  const maxD = Math.max(1, safeNum(maxDistanceKm, 30) || 30);
  if (d == null) return 0.45;
  if (d <= 0) return 1;

  const x = d / maxD;
  if (x >= 1.25) return 0.03;
  if (x >= 1) return 0.08;

  const logistic = 1 / (1 + Math.exp(8 * (x - 0.75)));
  return clamp(logistic, 0, 1);
}

function priceScore(price, benchmarkMedian) {
  const p = safeNum(price, null);
  const med = safeNum(benchmarkMedian, null);
  if (p == null || med == null || med <= 0) return 0.5;
  const ratio = p / med;
  const logistic = 1 / (1 + Math.exp(3.2 * (ratio - 1)));
  return clamp(logistic, 0, 1);
}

function shortReason({ rating, reviews, distanceKm, priceDeltaPct, usePrice = true, useDistance = true }) {
  const parts = [];
  if (rating != null) parts.push(`${Number(rating).toFixed(1)}★`);
  if (reviews != null && reviews > 0) parts.push(`${reviews} anmeldelser`);
  if (useDistance && distanceKm != null) parts.push(`${Math.round(distanceKm)} km væk`);
  if (usePrice && priceDeltaPct != null) {
    if (priceDeltaPct <= -5) parts.push(`${Math.abs(priceDeltaPct)}% under benchmark`);
    else if (priceDeltaPct >= 5) parts.push(`${priceDeltaPct}% over benchmark`);
  }
  return parts.join(" • ");
}

function computeMechanicRecommendation(mechanic, context = {}) {
  const weights = normalizeWeights(context.weights);
  const useRating = weights.rating > 0.0001;
  const usePrice = weights.price > 0.0001;
  const useDistance = weights.distance > 0.0001;

  const rating = safeNum(mechanic?.provider?.avgRating, 0) || 0;
  const reviewCount = Math.max(0, safeNum(mechanic?.provider?.reviewCount, 0) || 0);
  const price = safeNum(mechanic?.price, null);
  const distanceKm = safeNum(mechanic?.distanceKm, null);

  const benchmarkMedian = safeNum(context?.benchmark?.median, null);
  const maxDistanceKm = safeNum(context?.maxDistanceKm, 30) || 30;

  const bayesRating = bayesianRating(rating, reviewCount, context?.globalRatingMean ?? 4.2, 10);
  // Conservative shrinkage: avoid boosting low raw ratings too aggressively.
  const weightedRating =
    rating > 0 && bayesRating > rating ? rating + (bayesRating - rating) * 0.2 : bayesRating;
  const ratingMain = clamp(weightedRating / 5, 0, 1);
  const ratingConf = confidenceScore(reviewCount);
  const ratingNorm = clamp(0.75 * ratingMain + 0.25 * ratingConf, 0, 1);

  const priceNorm = usePrice ? priceScore(price, benchmarkMedian) : 0;
  const distanceNorm = useDistance ? distanceScore(distanceKm, maxDistanceKm) : 0;

  const relevantCompletedJobs = Math.max(0, safeNum(mechanic?.relevantCompletedJobs, 0) || 0);
  const responseHours = safeNum(mechanic?.responseHours, null);
  const acceptRate = safeNum(mechanic?.provider?.acceptRate, null);
  const lastActiveDays = safeNum(mechanic?.provider?.lastActiveDays, null);

  const relJobsNorm = clamp(Math.log1p(relevantCompletedJobs) / Math.log1p(30), 0, 1);
  const responseNorm = responseHours == null ? 0.5 : clamp(1 - responseHours / 24, 0, 1);
  const acceptNorm = acceptRate == null ? 0.5 : clamp(acceptRate, 0, 1);
  const activeNorm = lastActiveDays == null ? 0.5 : clamp(1 - lastActiveDays / 30, 0, 1);

  const ratingPts = weights.rating * ratingNorm * 100;
  const pricePts = weights.price * priceNorm * 100;
  const distancePts = weights.distance * distanceNorm * 100;

  // Hold tie-breakers lavere end hovedfaktorerne, så slider-valg slår tydeligt igennem.
  const tieBreakerPts =
    (0.02 * relJobsNorm + 0.01 * responseNorm + 0.005 * acceptNorm + 0.005 * activeNorm) * 100;
  // Total score follows the selected weights only.
  const score = clamp((ratingPts + pricePts + distancePts) / 100, 0, 1) * 100;

  const priceDeltaPct =
    benchmarkMedian && price ? Math.round(((price - benchmarkMedian) / benchmarkMedian) * 100) : null;

  const reasons = [];
  const tradeOffs = [];

  if (useRating && weightedRating >= 4.6) reasons.push(`Høj kvalitetsscore (${weightedRating.toFixed(2)}/5) med stærk review-confidence.`);
  if (useRating && reviewCount >= 20) reasons.push(`Mange anmeldelser (${reviewCount}) gør vurderingen mere stabil.`);
  if (useDistance && distanceKm != null && distanceKm <= maxDistanceKm) {
    reasons.push(`Afstand ${Math.round(distanceKm)} km er inden for din grænse på ${Math.round(maxDistanceKm)} km.`);
  }
  if (usePrice && priceDeltaPct != null && priceDeltaPct <= -5) {
    reasons.push(`Pris er ${Math.abs(priceDeltaPct)}% under benchmark i dette område/kategori.`);
  }

  if (usePrice && priceDeltaPct != null && priceDeltaPct >= 10) {
    tradeOffs.push(`Prisen er ${priceDeltaPct}% over benchmark, men kvalitet og/eller erfaring trækker op.`);
  }
  if (useDistance && distanceKm != null && distanceKm > maxDistanceKm) {
    tradeOffs.push(`Afstanden (${Math.round(distanceKm)} km) er over din standardgrænse (${Math.round(maxDistanceKm)} km).`);
  }
  if (useRating && reviewCount <= 2) {
    tradeOffs.push("Få anmeldelser giver lavere sikkerhed i rating-scoren.");
  }
  const explanationParts = [];
  if (useRating) {
    explanationParts.push(
      weightedRating
        ? `Rating (${weightedRating.toFixed(2)})${reviewCount ? ` og ${reviewCount} anmeldelser` : ""} trækker op.`
        : "Rating-data er begrænset."
    );
  }
  if (useDistance) {
    explanationParts.push(
      distanceKm != null
        ? `Afstanden er ${Math.round(distanceKm)} km${maxDistanceKm ? ` (max ${Math.round(maxDistanceKm)} km)` : ""}.`
        : "Afstand mangler og vægtes neutralt."
    );
  }
  if (usePrice) {
    explanationParts.push(
      priceDeltaPct != null
        ? priceDeltaPct < 0
          ? `Prisen er ${Math.abs(priceDeltaPct)}% under benchmark.`
          : priceDeltaPct > 0
          ? `Prisen er ${priceDeltaPct}% over benchmark.`
          : "Prisen ligger tæt på benchmark."
        : "Prisbenchmark mangler, så pris vægtes konservativt."
    );
  }
  const dynamicExplanation = explanationParts.join(" ");

  return {
    id: mechanic?.id || null,
    score: Number(score.toFixed(2)),
    breakdown: {
      ratingScore: Number((ratingNorm * 100).toFixed(1)),
      priceScore: Number((priceNorm * 100).toFixed(1)),
      distanceScore: Number((distanceNorm * 100).toFixed(1)),
      ratingPoints: Number(ratingPts.toFixed(1)),
      pricePoints: Number(pricePts.toFixed(1)),
      distancePoints: Number(distancePts.toFixed(1)),
      tieBreakerPoints: Number(tieBreakerPts.toFixed(1)),
    },
    shortReason: shortReason({
      rating: useRating ? weightedRating : null,
      reviews: useRating ? reviewCount : null,
      distanceKm,
      priceDeltaPct,
      usePrice,
      useDistance,
    }),
    reasons,
    tradeOffs,
    explanation: dynamicExplanation,
    meta: {
      weights,
      useRating,
      usePrice,
      useDistance,
      priceDeltaPct,
      relevantCompletedJobs,
      responseHours,
      benchmarkMedian,
      benchmarkSampleSize: context?.benchmark?.sampleSize ?? 0,
    },
  };
}

export {
  clamp,
  safeNum,
  median,
  percentile,
  normalizeWeights,
  bayesianRating,
  confidenceScore,
  distanceScore,
  priceScore,
  shortReason,
  computeMechanicRecommendation,
};
