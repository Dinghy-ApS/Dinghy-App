// components/mechanics/requests/AssignedJobsScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  SafeAreaView,
  View,
  Text,
  FlatList,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import { useFocusEffect } from "@react-navigation/native";
import {
  getTransportModeBadgeLabel,
  getTransportModeHint,
  getTransportModeIcon,
  normalizeTransportMode,
} from "../../../constants/transportModes";

import styles from "../../../styles/mechanics/requests/requestsfeed/jobsFeedStyles";
import JobCard from "./JobCard";

import {
  DKK,
  getServiceCatalogMap,
  listAssignedJobs,
  listenAssignedJobs,
  normalizeServiceRequest,
  shortLocationLabel,
  toFiniteOrNull,
  openMapsRoute,
} from "../../../services/requestsService";
import { supabase } from "../../../supabase";
import ScreenLoader from "../../shared/ScreenLoader";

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

// ✅ "Mine opgaver" skal kun vise aktive jobs
const ACTIVE_STATUSES = new Set(["assigned", "accepted", "booked", "in_progress"]);

export default function AssignedJobsScreen({ navigation }) {
  const queryClient = useQueryClient();
  const [uid, setUid] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // ✅ Undgå dobbelt header
  useEffect(() => {
    navigation?.setOptions?.({ headerShown: false });
  }, [navigation]);

  // Load uid fra auth ved mount
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setUid(data?.session?.user?.id ?? null);
    });
    return () => { alive = false; };
  }, []);

  // Servicekatalog — delt cache med JobsFeedScreen (staleTime 30 min)
  const { data: catalogMap = {} } = useQuery({
    queryKey: ["serviceCatalog"],
    queryFn: getServiceCatalogMap,
    staleTime: 30 * 60 * 1000,
  });

  // Tildelte jobs for denne provider
  const { data: jobs = [], isPending: loading, refetch: refetchJobs } = useQuery({
    queryKey: ["assignedJobs", uid],
    queryFn: () => listAssignedJobs(uid),
    enabled: !!uid,
    staleTime: 5 * 60 * 1000,
  });

  // Realtime: skriv direkte til query-cachen ved ændringer
  useEffect(() => {
    if (!uid) return;

    const unsub = listenAssignedJobs?.(
      uid,
      (nextRows) => queryClient.setQueryData(["assignedJobs", uid], Array.isArray(nextRows) ? nextRows : []),
      (err) => console.warn("AssignedJobs realtime error:", err)
    );

    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, [uid, queryClient]);

  // Refresh når skærmen får fokus (efter FinishJob/JobDetail)
  useFocusEffect(
    useCallback(() => {
      if (uid) refetchJobs();
    }, [uid, refetchJobs])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetchJobs();
    } finally {
      setRefreshing(false);
    }
  }, [refetchJobs]);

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
        const transportMode = normalizeTransportMode(
          j?.transportMode ??
            j?.transport_mode ??
            (Boolean(j?.owner_delivers_boat ?? j?.ownerDeliversBoat) ? "dropoff" : "pickup")
        );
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

        const infoRows = [];
        if (place) infoRows.push({ key: "place", icon: "location-outline", label: place });
        if (j.deadlineLabel) infoRows.push({ key: "deadline", icon: "calendar-outline", label: `Deadline: ${j.deadlineLabel}` });
        const transportLabel = getTransportModeBadgeLabel(transportMode);
        const transportHint = getTransportModeHint(transportMode, { ownerDeliveryDistanceKm });
        infoRows.push({
          key: "transport",
          icon: getTransportModeIcon(transportMode),
          label: transportHint,
        });

        return {
          ...j,
          priceLabel,
          meta: infoRows.map((x) => x.label).filter(Boolean).join(" • "),
          infoRows,
          transportLabel,
          transportHint,
          transportMode,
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
    if (!ok) DinghyAlert.show("Kunne ikke åbne Maps", "Prøv igen.", { type: "danger" });
  }, []);

  if (loading) {
    return <ScreenLoader message="Henter mine opgaver…" />;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <View style={styles.topRow}>
            <Text style={styles.headerTitle}>Mine opgaver</Text>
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
                  <Text style={styles.groupCount}>{group.jobs.length} {group.jobs.length === 1 ? "opgave" : "opgaver"}</Text>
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
