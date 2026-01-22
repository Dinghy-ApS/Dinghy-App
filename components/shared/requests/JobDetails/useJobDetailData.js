// components/shared/requests/JobDetails/useJobDetailData.js
import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { useFocusEffect } from "@react-navigation/native";

import { supabase } from "../../../../supabase";

import {
  getCurrentUserId,
  getServiceCatalogMap,
  getJobDetail,
} from "../../../../services/requestsService";

/* ---------- Provider fetch ---------- */
async function fetchProvidersMap(profileIds) {
  const ids = Array.from(new Set((profileIds || []).filter(Boolean).map(String)));
  if (!ids.length) return new Map();

  // 1) RPC (best)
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
      });
    }
    return map;
  }

  // 2) fallback: providers table
  const { data: provs } = await supabase
    .from("providers")
    .select("profile_id,company_name,rating,rating_sum,rating_count")
    .in("profile_id", ids);

  const map = new Map();
  for (const id of ids) {
    const p = (provs || []).find((x) => String(x.profile_id) === String(id));
    const direct = Number(p?.rating);
    const sum = Number(p?.rating_sum ?? 0);
    const cnt = Number(p?.rating_count ?? 0);

    map.set(String(id), {
      id: String(id),
      name: p?.company_name || "Mekaniker",
      avgRating: Number.isFinite(direct) ? direct : cnt > 0 ? sum / cnt : 0,
      reviewCount: cnt,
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
  return (data || []).map(hydrateBid).filter(Boolean);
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
      const s = pid ? providerCacheRef.current.get(pid) : null;
      return {
        ...b,
        provider: {
          name: s?.name || "Ukendt mekaniker",
          avgRating: s?.avgRating ?? 0,
          reviewCount: s?.reviewCount ?? 0,
        },
      };
    });
  }, []);

  const reload = useCallback(
    async ({ silent = false } = {}) => {
      if (!jobId) return;

      if (!silent) setLoading(true);

      try {
        const [id, map, sr] = await Promise.all([
          getCurrentUserId(),
          getServiceCatalogMap(),
          getJobDetail(jobId),
        ]);

        setUid(id);
        setCatalogMap(map || {});
        setJobRaw(sr || null);

        const b = sr?.boat ?? sr?.boats ?? null;
        setBoat(Array.isArray(b) ? b[0] : b || null);

        const bidRows = await listAllBidsForJob(jobId).catch(() => []);
        const enriched = await enrichBids(bidRows).catch(() => bidRows);

        setBids(Array.isArray(enriched) ? enriched : []);
      } catch (e) {
        console.error("JobDetail reload error:", e);
        Alert.alert("Fejl", e?.message || "Kunne ikke hente job.");
        setJobRaw(null);
        setBoat(null);
        setBids([]);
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
    loading,
    saving,
    setSaving,
    reload,
  };
}
