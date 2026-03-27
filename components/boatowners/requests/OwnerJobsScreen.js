import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from "react-native";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

import { supabase } from "../../../supabase";
import styles, { COLORS } from "../../../styles/boatowners/requests/ownerJobsStyles";

import { listenOwnerRequestsSafe, getRequestsByOwnerPage } from "../../../services/requestsService";
import OwnerJobTile from "./OwnerJobTile";
import DinghyAlert from "../../../services/DinghyAlert";

const ACCENT = COLORS.primary;
const MUTED = COLORS.sub;

/* ---------- Labels (kategorier) ---------- */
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

/* ---------- Helpers ---------- */
const ts = (v) => {
  if (!v) return 0;
  try {
    const t = new Date(v).getTime();
    return Number.isFinite(t) ? t : 0;
  } catch {
    return 0;
  }
};

const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";

function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();

  if (["open", "åben", "aben", "aaben"].includes(s)) return "open";
  if (["assigned", "tildelt"].includes(s)) return "assigned";
  if (["in_progress", "in-progress", "i_gang", "i-gang", "igang"].includes(s)) return "in_progress";
  if (["completed", "afsluttet"].includes(s)) return "completed";
  if (["paid", "betalt"].includes(s)) return "paid";
  if (["reviewed", "anmeldt"].includes(s)) return "reviewed";
  if (["deleted", "slettet"].includes(s)) return "deleted";

  // fallback: hvis status er null/ukendt -> behandl som åben
  return "open";
}

function statusDisplayKey(raw) {
  const slug = normalizeStatus(raw);
  switch (slug) {
    case "open":
      return { label: "Åben", key: "open" };
    case "assigned":
      return { label: "Tildelt", key: "assigned" };
    case "in_progress":
      return { label: "I gang", key: "in_progress" };
    case "completed":
      return { label: "Afsluttet", key: "completed" };
    case "paid":
      return { label: "Betalt", key: "paid" };
    case "reviewed":
      return { label: "Anmeldt", key: "reviewed" };
    default:
      return { label: "Ukendt", key: "unknown" };
  }
}

function isReviewed(job) {
  if (!job) return false;

  const direct =
    job?.isReviewed === true ||
    job?.reviewGiven === true ||
    job?.review_given === true ||
    job?.__hasReview === true;

  const joined = Array.isArray(job?.reviews) ? job.reviews.length > 0 : false;
  const statusReviewed = normalizeStatus(job?.status) === "reviewed";

  return !!(direct || joined || statusReviewed);
}

function serviceTitle(job) {
  return (
    job?.title ||
    job?.payload?.title ||
    job?.service_name ||
    job?.serviceName ||
    job?.service_type ||
    "Serviceopgave"
  );
}

function deadlineLabel(job) {
  const t = job?.deadlineType ?? job?.deadline_type;
  if (!t || String(t).toLowerCase().includes("fleks")) return "Fleksibel";

  const raw = job?.deadline ?? job?.deadline_at;
  if (!raw) return String(t);

  const d = raw instanceof Date ? raw : new Date(raw);
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return String(t);

  const dateStr = d.toLocaleDateString("da-DK");
  return String(t).toLowerCase().includes("før") ? `Senest ${dateStr}` : dateStr;
}

function compactAddress(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return raw;

  const first = parts[0] || "";
  const second = parts[1] || "";
  const street = /\d/.test(first) ? first : /^\d+[A-Za-z]?$/.test(second) ? `${first} ${second}`.trim() : first;

  let postalCity = "";
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (/^\d{3,5}\s+.+/.test(p)) { postalCity = p; break; }
    if (/^\d{3,5}$/.test(p)) {
      const next = parts[i + 1] || "";
      postalCity = next && !/^\d+$/.test(next) && !/^region\b/i.test(next) ? `${p} ${next}` : p;
      break;
    }
  }

  let country = "";
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (!p || /^\d/.test(p) || /^region\b/i.test(p)) continue;
    country = p;
    break;
  }

  const out = [];
  const pushUnique = (v) => { const s = String(v || "").trim(); if (s && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s); };
  pushUnique(street);
  pushUnique(postalCity);
  pushUnique(country);
  return out.join(", ") || raw;
}

function getLocationLabel(job) {
  const raw = job?.location ?? null;
  if (!raw) return "";

  let label = "";
  if (typeof raw === "object" && raw?.label) label = String(raw.label);
  else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.label) label = String(parsed.label);
    } catch { label = raw; }
  }

  return compactAddress(label);
}

export default function OwnerJobsScreen() {
  const navigation = useNavigation();
  const queryClient = useQueryClient();

  const [ownerId, setOwnerId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState("open"); // "open" | "active"

  const unsubRef = useRef(null);

  // Cursor-baseret infinite scroll — henter 20 ad gangen sorteret by created_at DESC
  const {
    data: paginatedData,
    isPending,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: ["ownerRequestsPages", ownerId],
    queryFn: ({ pageParam }) => getRequestsByOwnerPage(ownerId, { pageParam }),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: !!ownerId,
    staleTime: 5 * 60 * 1000,
  });

  // Fladlæg alle sider og filtrer deleted
  const rows = useMemo(
    () =>
      paginatedData?.pages
        .flatMap((p) => p.data)
        .filter((r) => normalizeStatus(r?.status) !== "deleted") ?? null,
    [paginatedData]
  );

  // 1) load ownerId (+ mere robust via session + auth change)
  useEffect(() => {
    let alive = true;

    const boot = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!alive) return;
        setOwnerId(data?.session?.user?.id ?? null);
      } catch {
        if (!alive) return;
        setOwnerId(null);
      }
    };

    boot();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      setOwnerId(session?.user?.id ?? null);
    });

    return () => {
      alive = false;
      sub?.subscription?.unsubscribe?.();
    };
  }, []);

  // 2) realtime listener — invalider alle sider ved ændring (setQueryData virker ikke på infinite query)
  useEffect(() => {
    if (!ownerId) {
      unsubRef.current?.();
      unsubRef.current = null;
      return;
    }

    unsubRef.current?.();
    unsubRef.current = listenOwnerRequestsSafe(
      ownerId,
      () => queryClient.invalidateQueries({ queryKey: ["ownerRequestsPages", ownerId] }),
      (e) => {
        console.warn("[OwnerJobs realtime]", e?.message || e);
        refetch();
      }
    );

    return () => {
      unsubRef.current?.();
      unsubRef.current = null;
    };
  }, [ownerId, queryClient, refetch]);

  // ✅ 3) refresh ved fokus (særligt efter "opret opgave")
  useFocusEffect(
    useCallback(() => {
      if (ownerId) refetch();
    }, [ownerId, refetch])
  );

  // 4) manual refresh (pull)
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setTimeout(() => setRefreshing(false), 250);
    }
  }, [refetch]);

  // 5) sort + filter (fjern reviewed + deleted)
  const sorted = useMemo(() => {
    if (!Array.isArray(rows)) return null;

    const keep = rows.filter((r) => normalizeStatus(r?.status) !== "deleted" && !isReviewed(r));

    keep.sort(
      (a, b) =>
        Math.max(ts(b.updated_at), ts(b.accepted_at), ts(b.acceptedAt), ts(b.created_at)) -
        Math.max(ts(a.updated_at), ts(a.accepted_at), ts(a.acceptedAt), ts(a.created_at))
    );

    return keep;
  }, [rows]);

  const openJobs = useMemo(
    () => (sorted || []).filter((r) => normalizeStatus(r.status) === "open"),
    [sorted]
  );

  const activeJobs = useMemo(
    () => (sorted || []).filter((r) => normalizeStatus(r.status) !== "open"),
    [sorted]
  );

  // 6) normalize til tiles
  const items = useMemo(() => {
    const list = tab === "open" ? openJobs : activeJobs;

    return (list || [])
      .map((job) => {
        const st = statusDisplayKey(job?.status);
        const slug = normalizeStatus(job?.status);

        const location = getLocationLabel(job);
        const dl = deadlineLabel(job);

        const budget = Number(job?.budget ?? NaN);
        const accepted = Number(job?.acceptedPrice ?? job?.accepted_price ?? NaN);
        const priceLabel = Number.isFinite(accepted) && accepted > 0 ? DKK(accepted) : DKK(budget);

        const imageUrl =
          job?.image_url ||
          job?.imageUrl ||
          job?.payload?.image_url ||
          job?.payload?.imageUrl ||
          null;

        const metaBits = [];
        if (location) metaBits.push(location);
        if (dl) metaBits.push(`Deadline: ${dl}`);

        return {
          ...job,
          __title: serviceTitle(job),
          __meta: metaBits.join(" • "),
          __statusLabel: st.label,
          __statusKey: st.key,
          __statusSlug: slug,
          __priceLabel: priceLabel,
          __imageUrl: imageUrl,
          __rootId: rootIdFromServiceType(job?.service_type),
          __locationLabel: location,
          __deadlineLabel: dl,
        };
      })
      .filter(Boolean);
  }, [tab, openJobs, activeJobs]);

  // 7) grupper
  const groups = useMemo(() => {
    const map = new Map();

    for (const j of items) {
      const rootId = j.__rootId || "misc";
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

  // ---------- Actions ----------
  const openDetail = useCallback(
    (jobId) => navigation.navigate("JobDetail", { jobId, viewAs: "owner" }),
    [navigation]
  );

  const goToPayment = useCallback(
    (job) => {
      const providerId = job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;
      const amount = Number(job?.acceptedPrice ?? job?.accepted_price ?? 0);

      if (!providerId || !Number.isFinite(amount) || amount <= 0) {
        return DinghyAlert.show("Manglende info", "Betaling kan ikke åbnes – mangler pris eller mekaniker.", { type: "danger" });
      }

      navigation.navigate("OwnerCheckout", {
        jobId: job.id,
        providerId,
        amount,
        ownerId: job.owner_id,
      });
    },
    [navigation]
  );

  const openReview = useCallback(
    (job) => {
      const providerId = job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;
      if (!providerId) return DinghyAlert.show("Manglende info", "Mangler mekaniker på opgaven.", { type: "danger" });

      navigation.navigate("LeaveReview", {
        jobId: job.id,
        providerId,
        ownerId: job.owner_id,
      });
    },
    [navigation]
  );

  // ---------- Loading ----------
  if (isPending) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter opgaver…</Text>
      </View>
    );
  }

  const isEmptyOpen = tab === "open" && openJobs.length === 0;
  const isEmptyActive = tab === "active" && activeJobs.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.screen}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.topRow}>
            <Text style={styles.headerTitle}>Mine opgaver</Text>
          </View>

          {/* Segment */}
          <View style={styles.segmentWrap}>
            <View style={styles.segment}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setTab("open")}
                style={[styles.segmentBtn, tab === "open" && styles.segmentBtnActive]}
              >
                <Ionicons
                  name="radio-button-on"
                  size={16}
                  color={tab === "open" ? ACCENT : MUTED}
                  style={styles.segmentIcon}
                />
                <Text style={[styles.segmentLabel, tab === "open" && styles.segmentLabelActive]}>
                  Åben
                </Text>
                <Text style={[styles.segmentCount, tab === "open" && styles.segmentCountActive]}>
                  {openJobs.length}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setTab("active")}
                style={[styles.segmentBtn, tab === "active" && styles.segmentBtnActive]}
              >
                <Ionicons
                  name="time-outline"
                  size={16}
                  color={tab === "active" ? ACCENT : MUTED}
                  style={styles.segmentIcon}
                />
                <Text style={[styles.segmentLabel, tab === "active" && styles.segmentLabelActive]}>
                  I gang
                </Text>
                <Text style={[styles.segmentCount, tab === "active" && styles.segmentCountActive]}>
                  {activeJobs.length}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {isEmptyOpen ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyTitle}>Ingen åbne opgaver</Text>
            <Text style={styles.emptySubtitle}>
              Når du opretter en opgave, vil den dukke op her indtil den bliver tildelt.
            </Text>
          </View>
        ) : isEmptyActive ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyTitle}>Ingen igangværende opgaver</Text>
            <Text style={styles.emptySubtitle}>
              Når en mekaniker bliver tildelt din opgave, vises den her.
            </Text>
          </View>
        ) : (
          <FlatList
            data={groups}
            keyExtractor={(g) => g.key}
            contentContainerStyle={styles.groupListContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            onEndReached={() => { if (hasNextPage && !isFetchingNextPage) fetchNextPage(); }}
            onEndReachedThreshold={0.3}
            ListFooterComponent={isFetchingNextPage ? <ActivityIndicator style={{ marginVertical: 16 }} /> : null}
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
                    <OwnerJobTile
                      styles={styles}
                      job={item}
                      tab={tab}
                      onPress={() => openDetail(item.id)}
                      onPay={() => goToPayment(item)}
                      onReview={() => openReview(item)}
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
