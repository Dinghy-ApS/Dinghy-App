// components/mechanics/profile/ProviderCompletedJobsScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, TouchableOpacity, RefreshControl } from "react-native";
import { Feather } from "@expo/vector-icons";
import { supabase } from "../../../supabase";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";
import { listenProviderJobs } from "../../../services/providersService";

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
  return obj?.service_name || obj?.serviceName || obj?.title || obj?.name || obj?.service_type || null;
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

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter færdige jobs…</Text>
      </View>
    );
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
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Færdige jobs</Text>
        <Text style={styles.cardMeta}>Her finder du alle afsluttede opgaver.</Text>
      </View>

      {completed.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Ingen færdige jobs endnu</Text>
          <Text style={styles.emptyText}>Når dine jobs afsluttes, vises de her.</Text>
        </View>
      ) : (
        completed.map((item) => {
          const title = pickTitle(item) || `Job #${item?.id || "—"}`;
          const s = item.status || "completed";
          const price = pickGrossPrice(item);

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
            </TouchableOpacity>
          );
        })
      )}
    </ScrollView>
  );
}
