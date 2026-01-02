// /components/mechanics/AssignedJobsScreen.js
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { View, Text, FlatList, ActivityIndicator, TouchableOpacity, Alert } from "react-native";

import { supabase } from "../../../supabase";
import styles from "../../../styles/mechanics/requests/assignedJobsStyles";

function DKK(n) {
  return Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";
}

/** Flatten service catalog -> [{id,name}] */
function flattenLeaves(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const n of nodes) {
    if (!n) continue;
    if (Array.isArray(n.children) && n.children.length) {
      flattenLeaves(n.children, acc);
    } else if (n?.id && n?.name) {
      acc.push({ id: String(n.id), name: String(n.name) });
    }
  }
  return acc;
}

function safeJson(obj) {
  return obj && typeof obj === "object" ? obj : {};
}

export default function AssignedJobsScreen({ navigation }) {
  const [uid, setUid] = useState(null);

  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState([]);

  // service leaf id -> name
  const [serviceNameById, setServiceNameById] = useState({});

  // bid id -> price
  const [bidPriceById, setBidPriceById] = useState({});

  // 0) Hent current user id (Supabase)
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!alive) return;
        setUid(data?.session?.user?.id ?? null);
      } catch (e) {
        console.warn("AssignedJobsScreen: kunne ikke hente session:", e?.message);
        if (alive) setUid(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // 1) Hent service-katalog fra app_meta (key='service_catalog')
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase
          .from("app_meta")
          .select("value")
          .eq("key", "service_catalog")
          .maybeSingle();

        if (error) throw error;

        const value = data?.value;
        const catalog = Array.isArray(value?.catalog)
          ? value.catalog
          : Array.isArray(value)
          ? value
          : [];

        const leaves = flattenLeaves(catalog);
        const map = {};
        for (const l of leaves) map[l.id] = l.name;

        if (alive) setServiceNameById(map);
      } catch (e) {
        console.warn("AssignedJobsScreen: kunne ikke hente service_catalog:", e?.message);
        if (alive) setServiceNameById({});
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const serviceTitle = useCallback(
    (sr) => {
      const payload = safeJson(sr?.payload);

      // Forsøg flere felter (så vi er robuste)
      const leafId =
        payload?.service_type ||
        payload?.service_id ||
        payload?.service ||
        (Array.isArray(payload?.services) ? payload.services[0] : null);

      return (
        sr?.title ||
        payload?.service_name ||
        (leafId ? serviceNameById[String(leafId)] : null) ||
        (leafId ? String(leafId) : null) ||
        "Opgave"
      );
    },
    [serviceNameById]
  );

  const loadAssigned = useCallback(async () => {
    if (!uid) {
      setJobs([]);
      setBidPriceById({});
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      // NB: status i jeres DB er text – vi filtrerer på de “aktive” for provider
      const { data, error } = await supabase
        .from("service_requests")
        .select(
          "id, owner_id, provider_id, status, title, description, payload, accepted_bid_id, created_at, updated_at"
        )
        .eq("provider_id", uid)
        .in("status", ["assigned", "in_progress"])
        .order("updated_at", { ascending: false });

      if (error) throw error;

      const rows = Array.isArray(data) ? data : [];
      setJobs(rows);

      // Hent priser for accepted bids (én query)
      const bidIds = Array.from(
        new Set(rows.map((r) => r.accepted_bid_id).filter(Boolean).map(String))
      );

      if (bidIds.length === 0) {
        setBidPriceById({});
        return;
      }

      const { data: bids, error: bidErr } = await supabase
        .from("bids")
        .select("id, price")
        .in("id", bidIds);

      if (bidErr) throw bidErr;

      const map = {};
      for (const b of bids || []) {
        map[String(b.id)] = b?.price;
      }
      setBidPriceById(map);
    } catch (e) {
      console.error("AssignedJobsScreen load error:", e);
      Alert.alert("Fejl", e?.message || "Kunne ikke hente opgaver.");
      setJobs([]);
      setBidPriceById({});
    } finally {
      setLoading(false);
    }
  }, [uid]);

  // 2) Initial load + Realtime (service_requests ændringer)
  useEffect(() => {
    let isUnsubscribed = false;

    (async () => {
      await loadAssigned();
    })();

    if (!uid) return;

    const channel = supabase
      .channel(`assigned_jobs_${uid}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "service_requests",
          filter: `provider_id=eq.${uid}`,
        },
        async () => {
          if (isUnsubscribed) return;
          await loadAssigned();
        }
      )
      .subscribe();

    return () => {
      isUnsubscribed = true;
      supabase.removeChannel(channel);
    };
  }, [uid, loadAssigned]);

  const items = useMemo(() => {
    const enriched = (jobs || []).map((sr) => {
      const status = String(sr?.status || "").toLowerCase();
      const inProgress = status === "in_progress";
      const assigned = status === "assigned";

      const payload = safeJson(sr?.payload);

      const acceptedPriceFromBid =
        sr?.accepted_bid_id != null ? bidPriceById[String(sr.accepted_bid_id)] : null;

      const acceptedPrice =
        Number.isFinite(Number(acceptedPriceFromBid))
          ? Number(acceptedPriceFromBid)
          : Number.isFinite(Number(payload?.acceptedPrice))
          ? Number(payload.acceptedPrice)
          : Number.isFinite(Number(payload?.budget))
          ? Number(payload.budget)
          : null;

      return {
        key: String(sr.id),
        id: sr.id,
        status,
        inProgress,
        assigned,
        title: serviceTitle(sr),
        description: sr?.description || payload?.description || "",
        owner_id: sr?.owner_id,
        acceptedPrice,
        sr,
      };
    });

    // kun de “aktive”
    const visible = enriched.filter((x) => x.assigned || x.inProgress);

    visible.sort((a, b) => {
      const ta = a?.sr?.updated_at ? new Date(a.sr.updated_at).getTime() : 0;
      const tb = b?.sr?.updated_at ? new Date(b.sr.updated_at).getTime() : 0;
      return tb - ta;
    });

    return visible;
  }, [jobs, bidPriceById, serviceTitle]);

  const openDetails = (jobId) => navigation.navigate("JobDetail", { jobId });

  const openChat = (sr) =>
    navigation.navigate("Chat", {
      jobId: sr.id,
      ownerId: sr.owner_id,
      providerId: uid,
      otherName: "Bådejer",
    });

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter mine opgaver…</Text>
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={styles.screen}>
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Ingen opgaver</Text>
          <Text style={styles.emptySubtitle}>
            Når du bliver tildelt en opgave, vises den her indtil den er afsluttet.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={items}
        keyExtractor={(it) => it.key}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {item.title} {item.inProgress ? "⏳ (I gang)" : ""}
            </Text>

            {Number.isFinite(Number(item.acceptedPrice)) && (
              <Text style={styles.cardBudget}>{DKK(item.acceptedPrice)}</Text>
            )}

            {!!item.description && (
              <Text style={styles.cardDesc} numberOfLines={2}>
                {item.description}
              </Text>
            )}

            <View style={styles.rowButtons}>
              <TouchableOpacity style={styles.btnDark} onPress={() => openDetails(item.id)}>
                <Text style={styles.btnDarkText}>Detaljer</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.btnPrimary}
                onPress={() => openChat(item.sr)}
                disabled={!item?.sr}
              >
                <Text style={styles.btnPrimaryText}>
                  {item?.sr ? "Åbn chat" : "Henter…"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}
