import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../../../../supabase";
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

        map.set(id, {
          id,
          name,
          avgRating: Number(row.avg_rating || 0),
          reviewCount: Number(row.rating_count || 0),
          avatar: pickAvatar(row),
          lat: pickFirstNum(row, ["base_lat", "home_base_lat", "latitude", "lat"]),
          lng: pickFirstNum(row, ["base_lng", "home_base_lng", "longitude", "lng", "lon"]),
          acceptRate: pickFirstNum(row, ["accept_rate", "acceptRate"]),
          responseHours: pickFirstNum(row, ["response_hours", "avg_response_hours", "responseHours"]),
          completedJobs: pickFirstNum(row, ["completed_jobs", "jobs_completed"]),
          lastActiveAt: pickFirstVal(row, ["last_active_at", "updated_at"]),
        });
      }

      // RPC'en indeholder ofte ikke avatar -> suppler fra providers/profiles hvis muligt
      const missingAvatarIds = ids.filter((id) => !map.get(id)?.avatar);
      if (missingAvatarIds.length) {
        const [{ data: provs }, { data: profs }] = await Promise.all([
          supabase.from("providers").select("*").in("profile_id", missingAvatarIds),
          supabase.from("profiles").select("*").in("id", missingAvatarIds),
        ]);

        for (const id of missingAvatarIds) {
          const pr = (provs || []).find((x) => String(x?.profile_id) === String(id));
          const p = (profs || []).find((x) => String(x?.id) === String(id));
          if (!pr && !p) continue;

          const cur = map.get(String(id));
          if (!cur) continue;

          map.set(String(id), {
            ...cur,
            name: cur.name || pr?.company_name || p?.full_name || "Mekaniker",
            avatar: cur.avatar || pickAvatar(pr) || pickAvatar(p),
          });
        }
      }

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

    const direct = Number(prov?.rating);
    const sum = Number(prov?.rating_sum ?? 0);
    const cnt = Number(prov?.rating_count ?? 0);

    const avgRating = Number.isFinite(direct) ? direct : cnt > 0 ? sum / cnt : 0;
    const reviewCount = cnt;

    const name = prov?.company_name || prof?.full_name || "Mekaniker";
    const avatar = pickAvatar(prov) || pickAvatar(prof);

    map.set(String(id), {
      id: String(id),
      name,
      avgRating,
      reviewCount,
      avatar,
      lat: pickFirstNum(prov, ["base_lat", "home_base_lat", "latitude", "lat"]),
      lng: pickFirstNum(prov, ["base_lng", "home_base_lng", "longitude", "lng", "lon"]),
      acceptRate: pickFirstNum(prov, ["accept_rate", "acceptRate"]),
      responseHours: pickFirstNum(prov, ["response_hours", "avg_response_hours", "responseHours"]),
      completedJobs: pickFirstNum(prov, ["completed_jobs", "jobs_completed"]),
      lastActiveAt: pickFirstVal(prov, ["last_active_at", "updated_at"]),
    });
  }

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
    .select("id,service_request_id,provider_id,price,message,status,created_at,updated_at")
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

    const missing = ids.filter((id) => !providerCacheRef.current.has(id));
    if (missing.length) {
      const map = await fetchProvidersMap(missing);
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
        Alert.alert("Fejl", e?.message || "Kunne ikke hente job.");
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
