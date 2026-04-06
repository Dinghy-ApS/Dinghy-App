// components/mechanics/profile/ProviderCompletedJobsScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, TouchableOpacity, RefreshControl } from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import { Feather } from "@expo/vector-icons";
import { supabase } from "../../../supabase";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";
import { getCachedCategoryLabel, resolveCanonicalCategoryFields } from "../../../services/categories";
import { listenProviderJobs, setJobPortfolioVisibility } from "../../../services/providersService";
import ScreenLoader from "../../shared/ScreenLoader";

const DKK = (n) =>
  typeof n === "number" && Number.isFinite(n)
    ? new Intl.NumberFormat("da-DK", { style: "currency", currency: "DKK", maximumFractionDigits: 0 }).format(n)
    : "—";

function statusLabel(raw) {
  const s = String(raw || "").toLowerCase();
  if (s === "assigned") return "Tildelt";
  if (s === "in_progress" || s === "in-progress") return "I gang";
  if (s === "completed" || s === "done" || s === "closed") return "Afsluttet";
  if (s === "paid") return "Betalt";
  if (s === "reviewed") return "Afsluttet & anmeldt";
  return "Ukendt";
}

function pickTitle(obj = {}) {
  const categoryFields = resolveCanonicalCategoryFields({
    category_key: obj?.category_key,
    service_type: obj?.service_type ?? obj?.serviceType,
  });
  const categoryLabel = categoryFields.categoryKey
    ? getCachedCategoryLabel(categoryFields.categoryKey)
    : null;

  return (
    obj?.service_name ||
    obj?.serviceName ||
    obj?.title ||
    obj?.name ||
    categoryLabel ||
    obj?.category_key ||
    obj?.service_type ||
    null
  );
}

function pickGrossPrice(job) {
  const cands = [job?.accepted_price, job?.acceptedPrice, job?.price, job?.budget];
  for (const v of cands) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

export default function ProviderCompletedJobsScreen({ navigation }) {
  const [uid, setUid] = useState(null);
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [visibilityBusy, setVisibilityBusy] = useState({});

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!alive) return;
        setUid(data?.user?.id ?? null);
      } catch {
        if (!alive) return;
        setUid(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!uid) {
      setLoading(false);
      setJobs([]);
      return;
    }
    setLoading(true);
    setError(null);

    const unsub = listenProviderJobs(
      uid,
      (arr) => {
        setJobs(Array.isArray(arr) ? arr : []);
        setLoading(false);
      },
      (e) => {
        setError(e?.message || String(e));
        setLoading(false);
      }
    );

    return () => unsub?.();
  }, [uid]);

  const completed = useMemo(() => {
    const done = [];
    for (const j of jobs || []) {
      const s = String(j.status || "").toLowerCase();
      const isDone = ["completed", "done", "closed", "reviewed", "paid"].includes(s);
      if (isDone) done.push(j);
    }
    done.sort((a, b) => (new Date(b?.updated_at || b?.created_at || 0).getTime() || 0) - (new Date(a?.updated_at || a?.created_at || 0).getTime() || 0));
    return done;
  }, [jobs]);

  const onRefresh = useCallback(async () => {
    // vi lytter live – refresh bruges primært til UX
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  }, []);

  const onTogglePublic = useCallback(
    async (jobId, isPublic) => {
      if (!uid || !jobId) return;
      const key = String(jobId);
      setVisibilityBusy((prev) => ({ ...prev, [key]: true }));

      setJobs((prev) =>
        (prev || []).map((j) => (String(j?.id) === key ? { ...j, is_public: !isPublic } : j))
      );

      try {
        await setJobPortfolioVisibility({ jobId, providerId: uid, isPublic: !isPublic });
      } catch (e) {
        setJobs((prev) =>
          (prev || []).map((j) => (String(j?.id) === key ? { ...j, is_public: isPublic } : j))
        );
        DinghyAlert.show("Fejl", e?.message || "Kunne ikke opdatere portfolio-visning.", { type: "danger" });
      } finally {
        setVisibilityBusy((prev) => ({ ...prev, [key]: false }));
      }
    },
    [uid]
  );

  if (loading) {
    return <ScreenLoader message="Henter færdige opgaver…" />;
  }

  if (error) {
    return (
      <View style={styles.loader}>
        <Text style={styles.loaderText}>Fejl: {error}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, styles.contentRaised]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Færdige opgaver</Text>
        <Text style={styles.pageSubtitle}>Her finder du alle afsluttede opgaver.</Text>
      </View>

      {completed.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Ingen færdige opgaver endnu</Text>
          <Text style={styles.emptyText}>Når dine opgaver afsluttes, vises de her.</Text>
        </View>
      ) : (
        completed.map((item) => {
          const title = pickTitle(item) || `Job #${item?.id || "—"}`;
          const s = item.status || "completed";
          const price = pickGrossPrice(item);
          const isPublic = !!item?.is_public;
          const busyKey = String(item?.id);
          const busy = !!visibilityBusy[busyKey];

          return (
            <TouchableOpacity
              key={String(item.id)}
              style={[styles.jobCard, { marginBottom: 10 }]}
              onPress={() => navigation.navigate("JobDetail", { jobId: item.id })}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.jobTitle} numberOfLines={1}>
                  {title}
                </Text>
                {price != null ? <Text style={styles.jobPrice}>{DKK(price)}</Text> : null}
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
                <Text style={styles.cardMeta}>Status: {statusLabel(s)}</Text>
                <Feather name="chevron-right" size={18} color={COLORS.muted} />
              </View>

              <View style={{ marginTop: 10, flexDirection: "row", justifyContent: "flex-start" }}>
                <TouchableOpacity
                  onPress={() => onTogglePublic(item.id, isPublic)}
                  disabled={busy}
                  activeOpacity={0.9}
                  style={{
                    borderWidth: 1,
                    borderColor: isPublic ? "#BFDBFE" : "#D1D5DB",
                    backgroundColor: isPublic ? "#EFF6FF" : "#FFFFFF",
                    borderRadius: 999,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  }}
                >
                  <Text style={{ color: isPublic ? "#0A84FF" : "#475569", fontWeight: "900" }}>
                    {busy ? "Gemmer…" : isPublic ? "Vises i portfolio" : "Vis i portfolio"}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        })
      )}
    </ScrollView>
  );
}
