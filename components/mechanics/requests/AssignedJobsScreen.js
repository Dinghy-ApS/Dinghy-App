// components/mechanics/requests/AssignedJobsScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";

import styles from "../../../styles/mechanics/requests/requestsfeed/jobsFeedStyles";
import JobCard from "./JobCard";

import {
  DKK,
  getCurrentUserId,
  getServiceCatalogMap,
  listAssignedJobs,
  listenAssignedJobs,
  normalizeServiceRequest,
  shortLocationLabel,
  toFiniteOrNull,
  openMapsRoute,
} from "../../../services/requestsService";

/** Kategori labels (root id -> label) */
const ROOT_LABELS = {
  engine: "Motor",
  hull: "Skrog",
  electrical: "El",
  rigging: "Rig & sejl",
  winter: "Vinteropbevaring",
  plumbing: "Vand & gas",
  nav: "Elektronik",
  cleaning: "Rengøring & klargøring",
  misc: "Diverse",
};

function rootIdFromServiceType(serviceType) {
  const s = String(serviceType || "");
  if (!s) return "misc";
  const root = s.split(".")[0];
  return root || "misc";
}

function statusLabelDa(status) {
  const s = String(status || "").toLowerCase();
  if (s === "assigned" || s === "accepted" || s === "booked") return "Tildelt";
  if (s === "in_progress") return "I gang";
  if (s === "completed") return "Afsluttet";
  if (s === "paid") return "Betalt";
  if (s === "open") return "Åben";
  return s ? s.replaceAll("_", " ") : "";
}

function statusIconName(status) {
  const s = String(status || "").toLowerCase();
  if (s === "in_progress") return "time-outline";
  if (s === "completed" || s === "paid") return "checkmark-done-outline";
  if (s === "assigned" || s === "accepted" || s === "booked") return "briefcase-outline";
  return "ellipse-outline";
}

// ✅ “Mine opgaver” skal kun vise aktive jobs
const ACTIVE_STATUSES = new Set(["assigned", "accepted", "booked", "in_progress"]);

export default function AssignedJobsScreen({ navigation }) {
  const [uid, setUid] = useState(null);
  const [catalogMap, setCatalogMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [jobs, setJobs] = useState([]);

  // ✅ Undgå dobbelt header
  useEffect(() => {
    navigation?.setOptions?.({ headerShown: false });
  }, [navigation]);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const id = await getCurrentUserId();
      setUid(id || null);

      const map = await getServiceCatalogMap();
      setCatalogMap(map || {});

      if (!id) {
        setJobs([]);
        return;
      }

      const rows = await listAssignedJobs(id);
      setJobs(Array.isArray(rows) ? rows : []);
    } catch (e) {
      console.error("AssignedJobs load error:", e);
      Alert.alert("Fejl", e?.message || "Kunne ikke hente mine opgaver.");
      setJobs([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // ✅ 1) Load første gang
  useEffect(() => {
    load();
  }, [load]);

  // ✅ 2) Reload hver gang skærmen får fokus (når du kommer tilbage fra FinishJob/JobDetail)
  const firstFocusRef = useRef(true);
  useFocusEffect(
    useCallback(() => {
      const silent = !firstFocusRef.current;
      firstFocusRef.current = false;
      load({ silent });
    }, [load])
  );

  // ✅ 3) Realtime: opdater listen hvis job ændrer sig mens du står på “Mine opgaver”
  useEffect(() => {
    if (!uid) return;

    const unsub = listenAssignedJobs?.(
      uid,
      (nextRows) => setJobs(Array.isArray(nextRows) ? nextRows : []),
      (err) => console.warn("AssignedJobs realtime error:", err)
    );

    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, [uid]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load({ silent: true });
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  // Normalize -> tile items
  const items = useMemo(() => {
    return (jobs || [])
      .filter((sr) => ACTIVE_STATUSES.has(String(sr?.status || "").toLowerCase())) // ✅ skjul completed/paid
      .map((sr) => normalizeServiceRequest(sr, catalogMap))
      .filter(Boolean)
      .map((j) => {
        const place = j?.locationParsed?.label
          ? shortLocationLabel(j.locationParsed.label)
          : "";
        const ownerDeliversBoat = Boolean(j?.owner_delivers_boat ?? j?.ownerDeliversBoat);
        const ownerDeliveryDistanceKm = Number(j?.owner_delivery_distance_km ?? j?.ownerDeliveryDistanceKm);

        const accepted =
          toFiniteOrNull(j.accepted_price) ??
          toFiniteOrNull(j?.payload?.acceptedPrice) ??
          null;

        const budget =
          toFiniteOrNull(j.budget) ??
          toFiniteOrNull(j?.payload?.budget) ??
          null;

        const priceLabel =
          accepted !== null ? DKK(accepted) : budget !== null ? DKK(budget) : "—";

        const statusLabel = statusLabelDa(j.status);

        const infoRows = [];
        if (place) infoRows.push({ key: "place", icon: "location-outline", label: place });
        if (statusLabel) {
          infoRows.push({
            key: "status",
            icon: statusIconName(j.status),
            label: `Status: ${statusLabel}`,
          });
        }
        if (j.deadlineLabel) infoRows.push({ key: "deadline", icon: "calendar-outline", label: `Deadline: ${j.deadlineLabel}` });

        const transportLabel = ownerDeliversBoat
          ? "Bådejer afleverer"
          : "Mekaniker kommer";
        const transportHint =
          ownerDeliversBoat && Number.isFinite(ownerDeliveryDistanceKm) && ownerDeliveryDistanceKm > 0
            ? `Aflevering op til ${Math.round(ownerDeliveryDistanceKm)} km`
            : ownerDeliversBoat
            ? "Aflevering efter aftale"
            : "Arbejde ved bådens lokation";

        return {
          ...j,
          priceLabel,
          statusLabel,
          meta: infoRows.map((x) => x.label).filter(Boolean).join(" • "),
          infoRows,
          transportLabel,
          transportHint,
          transportMode: ownerDeliversBoat ? "owner_delivers" : "mechanic_comes",
          desc: j.description || "",
          rootId: rootIdFromServiceType(j.service_type),
        };
      });
  }, [jobs, catalogMap]);

  // grupper
  const groups = useMemo(() => {
    const map = new Map();
    for (const j of items) {
      const rootId = j.rootId || "misc";
      if (!map.has(rootId)) map.set(rootId, []);
      map.get(rootId).push(j);
    }

    const arr = Array.from(map.entries()).map(([rootId, jobsInGroup]) => ({
      key: rootId,
      title: ROOT_LABELS[rootId] || "Andre",
      rootId,
      jobs: jobsInGroup.slice(0, 20),
    }));

    arr.sort((a, b) => a.title.localeCompare(b.title, "da"));
    return arr;
  }, [items]);

  const openDetails = useCallback(
    (jobId) => navigation.navigate("JobDetail", { jobId, viewAs: "provider" }),
    [navigation]
  );

  const openRouteQuick = useCallback(async (job) => {
    if (!job?.locationParsed) return;
    const ok = await openMapsRoute(job.locationParsed);
    if (!ok) Alert.alert("Kunne ikke åbne Maps", "Prøv igen.");
  }, []);

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter mine opgaver…</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <View style={styles.topRow}>
            <View style={styles.topRowSpacer} />
            <Text style={styles.headerTitle}>Mine opgaver</Text>
            <View style={styles.topRowSpacer} />
          </View>
        </View>

        {groups.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyTitle}>Ingen opgaver</Text>
            <Text style={styles.emptySubtitle}>
              Når du bliver tildelt en opgave, vises den her indtil den er afsluttet.
            </Text>
          </View>
        ) : (
          <FlatList
            data={groups}
            keyExtractor={(g) => g.key}
            contentContainerStyle={styles.groupListContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            renderItem={({ item: group }) => (
              <View style={styles.groupSection}>
                <View style={styles.groupHeader}>
                  <Text style={styles.groupTitle}>{group.title}</Text>
                  <Text style={styles.groupCount}>{group.jobs.length} job</Text>
                </View>

                <FlatList
                  data={group.jobs}
                  keyExtractor={(j) => String(j.id)}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.hRowContent}
                  snapToAlignment="start"
                  decelerationRate="fast"
                  renderItem={({ item }) => (
                    <JobCard
                      variant="tile"
                      styles={styles}
                      job={item}
                      onPress={() => openDetails(item.id)}
                      onLongPress={() => openRouteQuick(item)}
                    />
                  )}
                />
              </View>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}
