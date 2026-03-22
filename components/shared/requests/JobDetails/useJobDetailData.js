import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../../../../supabase";
import DinghyAlert from "../../../../services/DinghyAlert";
import { getCurrentUserId, getServiceCatalogMap, getJobDetail } from "../../../../services/requestsService";

/* ---------- Provider helpers ---------- */

function pickAvatar(row) {
  const r = row && typeof row === "object" ? row : {};
  return (
    r.avatar_url ??
    r.avatarUrl ??
    r.avatar_path ??
    r.avatarPath ??
    r.avatar_key ??
    r.avatarKey ??
    r.profile_image ??
    r.profileImage ??
    r.profile_image_url ??
    r.profileImageUrl ??
    r.image_url ??
    r.imageUrl ??
    r.photo_url ??
    r.photoUrl ??
    r.picture_url ??
    r.pictureUrl ??
    r.picture ??
    r.photo ??
    r.image ??
    null
  );
}

function pickFirstNum(obj, keys = [], fallback = null) {
  for (const key of keys) {
    const n = Number(obj?.[key]);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function pickFirstVal(obj, keys = [], fallback = null) {
  for (const key of keys) {
    const v = obj?.[key];
    if (v !== undefined && v !== null && String(v).trim() !== "") return v;
  }
  return fallback;
}

function clampRating(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 5) return 5;
  return n;
}

function pickRatingCount(obj) {
  const count = pickFirstNum(obj, [
    "rating_count",
    "review_count",
    "reviews_count",
    "ratingCount",
    "reviewCount",
    "total_reviews",
  ]);
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Math.round(count);
}

function pickRatingAverage(obj) {
  const direct = pickFirstNum(obj, [
    "avg_rating",
    "avgRating",
    "average_rating",
    "rating_average",
    "rating_avg",
    "review_avg",
    "rating",
  ]);
  if (Number.isFinite(direct) && direct > 0) return clampRating(direct);

  const sum = pickFirstNum(obj, ["rating_sum", "review_sum", "reviews_rating_sum"], 0);
  const cnt = pickRatingCount(obj);
  if (Number.isFinite(sum) && cnt > 0) return clampRating(sum / cnt);
  return 0;
}

function normalizeCoords(latValue, lngValue) {
  const lat = Number(latValue);
  const lng = Number(lngValue);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { lat: null, lng: null };
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return { lat: null, lng: null };
  if (Math.abs(lat) < 0.000001 && Math.abs(lng) < 0.000001) return { lat: null, lng: null };
  return { lat, lng };
}

function parseMaybeObject(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function pickGeoCoords(source) {
  const row = source && typeof source === "object" ? source : {};
  const geo =
    parseMaybeObject(row?.geo) ??
    parseMaybeObject(row?.base_geo) ??
    parseMaybeObject(row?.baseGeo) ??
    parseMaybeObject(row?.location);
  const coordinates = Array.isArray(geo?.coordinates)
    ? geo.coordinates
    : Array.isArray(geo?.geometry?.coordinates)
    ? geo.geometry.coordinates
    : Array.isArray(geo)
    ? geo
    : null;

  const latRaw = pickFirstNum(
    row,
    ["base_lat", "home_base_lat", "default_location_lat", "latitude", "lat"],
    pickFirstNum(geo, ["lat", "latitude", "y"], pickFirstNum(coordinates, [1]))
  );
  const lngRaw = pickFirstNum(
    row,
    ["base_lng", "home_base_lng", "default_location_lng", "longitude", "lng", "lon"],
    pickFirstNum(geo, ["lng", "longitude", "lon", "x"], pickFirstNum(coordinates, [0]))
  );

  return normalizeCoords(latRaw, lngRaw);
}

async function applyReviewsAggregateFallback(map, providerIds) {
  const ids = Array.from(new Set((providerIds || []).filter(Boolean).map(String)));
  if (!ids.length) return map;

  let needsReviewFallback = ids.filter((id) => {
    const cur = map.get(String(id));
    if (!cur) return true;
    return !(Number(cur.avgRating) > 0);
  });

  if (!needsReviewFallback.length) return map;

  try {
    const { data: ratingAgg, error: aggErr } = await supabase.rpc("get_provider_rating_aggregates", {
      p_provider_ids: needsReviewFallback,
    });

    if (!aggErr && Array.isArray(ratingAgg) && ratingAgg.length) {
      for (const row of ratingAgg) {
        const providerId = String(row?.provider_id || "");
        if (!providerId) continue;

        const avgRating = clampRating(
          pickFirstNum(row, ["avg_rating", "average_rating", "avgRating", "rating_average"], 0)
        );
        const reviewCount = Math.max(
          0,
          Math.round(pickFirstNum(row, ["rating_count", "review_count", "reviewCount"], 0))
        );

        if (!(avgRating > 0) && !(reviewCount > 0)) continue;

        const cur = map.get(providerId) || {
          id: providerId,
          name: "Mekaniker",
          avgRating: 0,
          reviewCount: 0,
          avatar: null,
          lat: null,
          lng: null,
          acceptRate: null,
          responseHours: null,
          completedJobs: null,
          lastActiveAt: null,
        };

        map.set(providerId, {
          ...cur,
          avgRating: avgRating > 0 ? avgRating : cur.avgRating || 0,
          reviewCount: reviewCount > 0 ? reviewCount : cur.reviewCount || 0,
        });
      }
    }
  } catch {
    // ignore and continue with direct table fallback
  }

  needsReviewFallback = needsReviewFallback.filter((id) => {
    const cur = map.get(String(id));
    if (!cur) return true;
    return !(Number(cur.avgRating) > 0);
  });

  if (!needsReviewFallback.length) return map;

  try {
    const { data: reviews, error: reviewErr } = await supabase
      .from("reviews")
      .select("provider_id,rating")
      .in("provider_id", needsReviewFallback);

    if (reviewErr) {
      console.warn("[useJobDetailData] reviews fallback failed:", reviewErr?.message || reviewErr);
      return map;
    }

    if (!Array.isArray(reviews) || !reviews.length) return map;

    const aggregate = new Map();
    for (const row of reviews) {
      const providerId = String(row?.provider_id || "");
      if (!providerId) continue;
      const rating = Number(row?.rating);
      if (!Number.isFinite(rating) || rating <= 0) continue;

      const prev = aggregate.get(providerId) || { sum: 0, count: 0 };
      prev.sum += rating;
      prev.count += 1;
      aggregate.set(providerId, prev);
    }

    aggregate.forEach((meta, providerId) => {
      const cur = map.get(providerId) || {
        id: providerId,
        name: "Mekaniker",
        avgRating: 0,
        reviewCount: 0,
        avatar: null,
        lat: null,
        lng: null,
        acceptRate: null,
        responseHours: null,
        completedJobs: null,
        lastActiveAt: null,
      };

      const avgRating = meta.count > 0 ? clampRating(meta.sum / meta.count) : cur.avgRating || 0;
      const reviewCount = meta.count > 0 ? meta.count : cur.reviewCount || 0;

      map.set(providerId, {
        ...cur,
        avgRating,
        reviewCount,
      });
    });
  } catch (e) {
    console.warn("[useJobDetailData] reviews fallback exception:", e?.message || e);
  }

  return map;
}

async function fetchProvidersMap(profileIds) {
  const ids = Array.from(new Set((profileIds || []).filter(Boolean).map(String)));
  if (!ids.length) return new Map();

  // 1) RPC (best), hvis den findes/virker
  try {
    const { data, error } = await supabase.rpc("get_provider_public_summaries", {
      p_profile_ids: ids,
    });

    if (!error && Array.isArray(data)) {
      const map = new Map();

      for (const row of data) {
        const id = String(row.profile_id);
        const name = row.company_name || row.full_name || "Mekaniker";
        const coords = pickGeoCoords(row);
        const avgRating = pickRatingAverage(row);
        const reviewCount = pickRatingCount(row);

        map.set(id, {
          id,
          name,
          avgRating,
          reviewCount,
          avatar: pickAvatar(row),
          lat: coords.lat,
          lng: coords.lng,
          acceptRate: pickFirstNum(row, ["accept_rate", "acceptRate"]),
          responseHours: pickFirstNum(row, ["response_hours", "avg_response_hours", "responseHours"]),
          completedJobs: pickFirstNum(row, ["completed_jobs", "jobs_completed"]),
          lastActiveAt: pickFirstVal(row, ["last_active_at", "updated_at"]),
        });
      }

      // Suppler/normaliser med providers+profiles (avatar, coords, navn og evt ratings)
      const [{ data: provs }, { data: profs }] = await Promise.all([
        supabase.from("providers").select("*").in("profile_id", ids),
        supabase.from("profiles").select("*").in("id", ids),
      ]);

      for (const id of ids) {
        const pr = (provs || []).find((x) => String(x?.profile_id) === String(id));
        const p = (profs || []).find((x) => String(x?.id) === String(id));
        const coords = pickGeoCoords(pr || p);
        const providerAvg = pickRatingAverage(pr || {});
        const providerCount = pickRatingCount(pr || {});

        const cur = map.get(String(id)) || {
          id: String(id),
          name: "Mekaniker",
          avgRating: 0,
          reviewCount: 0,
          avatar: null,
          lat: null,
          lng: null,
          acceptRate: null,
          responseHours: null,
          completedJobs: null,
          lastActiveAt: null,
        };

        map.set(String(id), {
          ...cur,
          id: String(id),
          name: cur.name || pr?.company_name || p?.full_name || "Mekaniker",
          avatar: cur.avatar || pickAvatar(pr) || pickAvatar(p),
          lat: cur.lat ?? coords.lat ?? null,
          lng: cur.lng ?? coords.lng ?? null,
          avgRating: Number(cur.avgRating) > 0 ? cur.avgRating : providerAvg,
          reviewCount: Number(cur.reviewCount) > 0 ? cur.reviewCount : providerCount,
          acceptRate: cur.acceptRate ?? pickFirstNum(pr, ["accept_rate", "acceptRate"]),
          responseHours:
            cur.responseHours ??
            pickFirstNum(pr, ["response_hours", "avg_response_hours", "responseHours"]),
          completedJobs: cur.completedJobs ?? pickFirstNum(pr, ["completed_jobs", "jobs_completed"]),
          lastActiveAt: cur.lastActiveAt ?? pickFirstVal(pr, ["last_active_at", "updated_at"]),
        });
      }

      await applyReviewsAggregateFallback(map, ids);
      return map;
    }
  } catch {
    // ignore, fortsæt til fallback
  }

  // 2) fallback: providers + profiles
  const [{ data: provs }, { data: profs }] = await Promise.all([
    supabase.from("providers").select("*").in("profile_id", ids),
    supabase.from("profiles").select("*").in("id", ids),
  ]);

  const map = new Map();

  for (const id of ids) {
    const prov = (provs || []).find((x) => String(x?.profile_id) === String(id));
    const prof = (profs || []).find((x) => String(x?.id) === String(id));
    const provCoords = pickGeoCoords(prov);
    const profCoords = pickGeoCoords(prof);

    const avgRating = pickRatingAverage(prov || {});
    const reviewCount = pickRatingCount(prov || {});

    const name = prov?.company_name || prof?.full_name || "Mekaniker";
    const avatar = pickAvatar(prov) || pickAvatar(prof);

    map.set(String(id), {
      id: String(id),
      name,
      avgRating,
      reviewCount,
      avatar,
      lat: provCoords.lat ?? profCoords.lat ?? null,
      lng: provCoords.lng ?? profCoords.lng ?? null,
      acceptRate: pickFirstNum(prov, ["accept_rate", "acceptRate"]),
      responseHours: pickFirstNum(prov, ["response_hours", "avg_response_hours", "responseHours"]),
      completedJobs: pickFirstNum(prov, ["completed_jobs", "jobs_completed"]),
      lastActiveAt: pickFirstVal(prov, ["last_active_at", "updated_at"]),
    });
  }

  await applyReviewsAggregateFallback(map, ids);

  return map;
}

function hydrateBid(row) {
  if (!row) return null;
  const status = String(row.status || "active").toLowerCase();
  return {
    ...row,
    status,
    accepted: status === "accepted",
    rejected: status === "rejected",
  };
}

async function listAllBidsForJob(jobId) {
  const { data, error } = await supabase
    .from("bids")
    .select("*")
    .eq("service_request_id", jobId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  // ✅ FILTRÉR afviste/tilbagetrukne væk (men behold accepted + active)
  const rows = (data || []).map(hydrateBid).filter(Boolean);
  return rows.filter((b) => b.status === "active" || b.status === "accepted");
}

/* ---------- Review helper (NYT) ---------- */
async function hasReview(jobId) {
  if (!jobId) return false;

  try {
    const { data, error } = await supabase
      .from("reviews")
      .select("id")
      .eq("service_request_id", jobId)
      .limit(1);

    if (error) return false;
    return Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

export default function useJobDetailData(jobId) {
  const firstFocusRef = useRef(true);

  const [uid, setUid] = useState(null);
  const [catalogMap, setCatalogMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [jobRaw, setJobRaw] = useState(null);
  const [boat, setBoat] = useState(null);
  const [bids, setBids] = useState([]);

  // ✅ NYT: reviewed flag (bruges til at lukke chat/betaling og vise korrekt status)
  const [reviewed, setReviewed] = useState(false);

  const providerCacheRef = useRef(new Map());

  const enrichBids = useCallback(async (rows) => {
    const list = Array.isArray(rows) ? rows : [];
    const ids = Array.from(new Set(list.map((b) => b?.provider_id).filter(Boolean).map(String)));

    if (ids.length) {
      // Refresh altid for aktuelle bids, så nye anmeldelser/rating slår igennem med det samme.
      const map = await fetchProvidersMap(ids);
      map.forEach((v, k) => providerCacheRef.current.set(k, v));
    }

    return list.map((b) => {
      const pid = b?.provider_id ? String(b.provider_id) : null;
      const p = pid ? providerCacheRef.current.get(pid) : null;

      return {
        ...b,
        provider: {
          id: pid,
          name: p?.name || "Ukendt mekaniker",
          avgRating: p?.avgRating ?? 0,
          reviewCount: p?.reviewCount ?? 0,
          avatar: p?.avatar || null,
          lat: p?.lat ?? null,
          lng: p?.lng ?? null,
          acceptRate: p?.acceptRate ?? null,
          responseHours: p?.responseHours ?? null,
          completedJobs: p?.completedJobs ?? null,
          lastActiveAt: p?.lastActiveAt ?? null,
        },
      };
    });
  }, []);

  const reload = useCallback(
    async ({ silent = false } = {}) => {
      if (!jobId) return;
      if (!silent) setLoading(true);

      try {
        // ✅ NYT: hent reviewed parallelt
        const [id, map, sr, rev] = await Promise.all([
          getCurrentUserId(),
          getServiceCatalogMap(),
          getJobDetail(jobId),
          hasReview(jobId),
        ]);

        setUid(id);
        setCatalogMap(map || {});
        setJobRaw(sr || null);

        const b = sr?.boat ?? sr?.boats ?? null;
        setBoat(Array.isArray(b) ? b[0] : b || null);

        setReviewed(Boolean(rev));

        const bidRows = await listAllBidsForJob(jobId).catch(() => []);
        const enriched = await enrichBids(bidRows).catch(() => bidRows);

        setBids(Array.isArray(enriched) ? enriched : []);
      } catch (e) {
        console.error("JobDetail reload error:", e);
        DinghyAlert.show("Fejl", e?.message || "Kunne ikke hente opgave.", { type: "danger" });
        setJobRaw(null);
        setBoat(null);
        setBids([]);
        setReviewed(false);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [jobId, enrichBids]
  );

  useFocusEffect(
    useCallback(() => {
      const silent = !firstFocusRef.current;
      firstFocusRef.current = false;
      reload({ silent });
    }, [reload])
  );

  return {
    uid,
    catalogMap,
    jobRaw,
    boat,
    bids,
    reviewed, // ✅ NYT
    loading,
    saving,
    setSaving,
    reload,
  };
}
