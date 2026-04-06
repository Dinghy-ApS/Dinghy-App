import { supabase } from "../../supabase";
import { normalizeSupabaseError } from "../_shared/utils";
import { getCachedCategoryLabel, resolveCanonicalCategoryFields } from "../categories";

function normalizeMedia(raw, imageUrl = null) {
  const out = [];
  const arr = Array.isArray(raw) ? raw : [];

  for (const item of arr) {
    if (!item) continue;
    if (typeof item === "string") {
      out.push({ path: item, type: "image" });
      continue;
    }
    const path = item.path || item.uri || item.url || null;
    if (!path) continue;
    out.push({ path, type: item.type === "video" ? "video" : "image" });
  }

  if (imageUrl && !out.some((x) => String(x.path) === String(imageUrl))) {
    out.unshift({ path: imageUrl, type: "image" });
  }

  return out.slice(0, 8);
}

function sanitizeLocation(_loc) {
  return null;
}

function toPortfolioItem(r) {
  const payload = r?.payload && typeof r.payload === "object" ? r.payload : {};
  const categoryFields = resolveCanonicalCategoryFields({
    category_key: r?.category_key ?? payload?.category_key ?? payload?.categoryKey,
    service_type: r?.service_type ?? payload?.service_type ?? payload?.serviceType,
  });
  const categoryLabel = categoryFields.categoryKey
    ? getCachedCategoryLabel(categoryFields.categoryKey)
    : null;
  const title = r?.title || r?.service_name || payload?.title || "Serviceopgave";
  const summary = String(r?.public_summary || payload?.public_summary || "").trim();
  const categoryText = r?.service_name || categoryLabel || r?.category_key || r?.service_type || "service";
  const description = summary || `Afsluttet opgave inden for ${categoryText}.`;
  const boatType =
    payload?.boat_type || payload?.boatType || payload?.boat_category || payload?.boatCategory || null;

  const accepted = Number(r?.accepted_price);
  const budget = Number(r?.budget);
  const priceMin = Number.isFinite(accepted) && accepted > 0 ? accepted : Number.isFinite(budget) && budget > 0 ? budget : null;

  return {
    id: r.id,
    title,
    category: r?.service_name || categoryLabel || r?.category_key || r?.service_type || null,
    description,
    completed_at: r?.updated_at || r?.created_at || null,
    boat_type: boatType,
    price_min: priceMin,
    price_max: null,
    image_url: r?.image_url || null,
    media: normalizeMedia(r?.media, r?.image_url || null),
    location: sanitizeLocation(r?.location),
  };
}

export async function setJobPortfolioVisibility({ jobId, providerId, isPublic }) {
  if (!jobId) throw new Error("Mangler jobId.");
  if (!providerId) throw new Error("Mangler providerId.");

  const { data, error } = await supabase
    .from("service_requests")
    .update({ is_public: !!isPublic, updated_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("provider_id", providerId)
    .in("status", ["completed", "paid", "reviewed"])
    .select("id,is_public")
    .maybeSingle();

  if (error) throw normalizeSupabaseError(error, "Kunne ikke opdatere portfolio-visning");
  if (!data?.id) throw new Error("Kunne ikke opdatere – job er ikke afsluttet eller tilhører ikke dig.");
  return data;
}

export async function listProviderPublicPortfolio({ providerId, page = 0, pageSize = 10 }) {
  if (!providerId) return { items: [], hasMore: false };

  const from = Math.max(0, Number(page) || 0) * (Number(pageSize) || 10);
  const to = from + (Number(pageSize) || 10) - 1;

  const { data, error } = await supabase
    .from("service_requests")
    .select(
      "id,title,service_name,category_key,category_root,service_type,public_summary,payload,updated_at,created_at,accepted_price,budget,image_url,media,location"
    )
    .eq("provider_id", providerId)
    .eq("is_public", true)
    .in("status", ["completed", "paid", "reviewed"])
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente portfolio");

  const rows = Array.isArray(data) ? data : [];
  return {
    items: rows.map(toPortfolioItem),
    hasMore: rows.length >= (Number(pageSize) || 10),
  };
}

export async function listProviderPortfolioPreview(providerId, limit = 3) {
  const { items } = await listProviderPublicPortfolio({ providerId, page: 0, pageSize: limit });
  return items;
}
