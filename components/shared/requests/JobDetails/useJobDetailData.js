// components/shared/requests/JobDetail/useJobDetailData.js
import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { useFocusEffect } from "@react-navigation/native";

import {
  getCurrentUserId,
  getServiceCatalogMap,
  getJobDetail,
  listBidsForJob,
} from "../../../../services/requestsService";

export default function useJobDetailData(jobId) {
  const firstFocusRef = useRef(true);

  const [uid, setUid] = useState(null);
  const [catalogMap, setCatalogMap] = useState({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [jobRaw, setJobRaw] = useState(null);
  const [boat, setBoat] = useState(null);
  const [bids, setBids] = useState([]);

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

        const bidRows = await listBidsForJob(jobId);
        setBids(Array.isArray(bidRows) ? bidRows : []);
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
    [jobId]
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
