import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../../../../supabase";
import DinghyAlert from "../../../../services/DinghyAlert";
import { getCurrentUserId, getServiceCatalogMap, getJobDetail } from "../../../../services/requestsService";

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

export default function useJobStatusData(jobId) {
  const firstFocusRef = useRef(true);

  const [uid, setUid] = useState(null);
  const [catalogMap, setCatalogMap] = useState({});
  const [jobRaw, setJobRaw] = useState(null);
  const [boat, setBoat] = useState(null);
  const [reviewed, setReviewed] = useState(false);

  const [loading, setLoading] = useState(true);

  const reload = useCallback(
    async ({ silent = false } = {}) => {
      if (!jobId) return;
      if (!silent) setLoading(true);

      try {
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
      } catch (e) {
        console.error("JobStatus reload error:", e);
        DinghyAlert.show("Fejl", e?.message || "Kunne ikke hente status.", { type: "danger" });
        setJobRaw(null);
        setBoat(null);
        setReviewed(false);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [jobId]
  );

  useFocusEffect(
    useCallback(() => {
      const silent = !firstFocusRef.current;
      firstFocusRef.current = false;
      reload({ silent });
    }, [reload])
  );

  return { uid, catalogMap, jobRaw, boat, reviewed, loading, reload };
}
