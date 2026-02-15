import { supabase } from "../../supabase";
import { median, percentile, safeNum } from "./scoringModel";

export async function getPriceBenchmark(category, region) {
  const categoryRoot = String(category || "").split(".")[0] || null;
  const regionNorm = String(region || "").trim().toLowerCase();

  const { data, error } = await supabase
    .from("service_requests")
    .select("accepted_price, budget, service_type, status, location")
    .in("status", ["completed", "paid", "reviewed"])
    .limit(2000);

  if (error) throw error;

  const rows = Array.isArray(data) ? data : [];
  const toPrice = (r) => {
    const p = safeNum(r?.accepted_price, null);
    if (p != null && p > 0) return p;
    const b = safeNum(r?.budget, null);
    return b != null && b > 0 ? b : null;
  };

  const withPrice = rows.map((r) => ({ ...r, _price: toPrice(r) })).filter((r) => r._price != null);

  const inCategory = categoryRoot
    ? withPrice.filter((r) => String(r?.service_type || "").split(".")[0] === categoryRoot)
    : withPrice;

  const inRegion = regionNorm
    ? inCategory.filter((r) => {
        const loc = r?.location;
        const label =
          typeof loc === "string"
            ? loc
            : typeof loc === "object" && loc
            ? loc.label || loc.address || ""
            : "";
        return String(label || "").toLowerCase().includes(regionNorm);
      })
    : inCategory;

  const target = inRegion.length >= 8 ? inRegion : inCategory.length >= 8 ? inCategory : withPrice;
  const prices = target.map((r) => r._price);

  return {
    median: median(prices),
    p75: percentile(prices, 0.75),
    sampleSize: prices.length,
    usedFallback: target !== inRegion,
    scope:
      target === inRegion
        ? "region+category"
        : target === inCategory
        ? "category"
        : "global",
  };
}
export { computeMechanicRecommendation } from "./scoringModel";
