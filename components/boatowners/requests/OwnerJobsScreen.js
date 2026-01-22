import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Alert,
  TouchableOpacity,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";

import styles, { COLORS } from "../../../styles/boatowners/requests/ownerJobsStyles";

import { listenOwnerRequestsSafe, getRequestsByOwner } from "../../../services/requestsService";
import OwnerJobTile from "./OwnerJobTile";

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

  // english
  if (["open"].includes(s)) return "open";
  if (["assigned"].includes(s)) return "assigned";
  if (["in_progress", "in-progress"].includes(s)) return "in_progress";
  if (["completed"].includes(s)) return "completed";
  if (["paid"].includes(s)) return "paid";
  if (["reviewed"].includes(s)) return "reviewed";
  if (["deleted"].includes(s)) return "deleted";

  // danish
  if (["åben", "aben", "aaben"].includes(s)) return "open";
  if (["tildelt"].includes(s)) return "assigned";
  if (["i_gang", "i-gang", "igang"].includes(s)) return "in_progress";
  if (["afsluttet"].includes(s)) return "completed";
  if (["betalt"].includes(s)) return "paid";
  if (["anmeldt"].includes(s)) return "reviewed";
  if (["slettet"].includes(s)) return "deleted";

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
    job?.service_name ||
    job?.serviceName ||
    job?.service_type ||
    job?.title ||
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

function getLocationLabel(job) {
  const raw = job?.location ?? null;
  if (!raw) return "";

  if (typeof raw === "object" && raw?.label) return String(raw.label);

  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.label) return String(parsed.label);
    } catch {
      // ignore
    }
  }

  return "";
}

export default function OwnerJobsScreen() {
  const navigation = useNavigation();

  const [ownerId, setOwnerId] = useState(null);
  const [rows, setRows] = useState(null);

  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState("open"); // "open" | "active"

  const unsubRef = useRef(null);

  // 1) load ownerId
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!alive) return;
        setOwnerId(data?.user?.id ?? null);
      } catch {
        if (!alive) return;
        setOwnerId(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // 2) realtime listener
  useEffect(() => {
    if (!ownerId) {
      setRows([]);
      return;
    }

    setRows(null);

    unsubRef.current?.();
    unsubRef.current = listenOwnerRequestsSafe(
      ownerId,
      (list) => {
        const arr = Array.isArray(list) ? list : [];
        const cleaned = arr.filter((r) => normalizeStatus(r?.status) !== "deleted");
        setRows(cleaned);
      },
      () => setRows([])
    );

    return () => unsubRef.current?.();
  }, [ownerId]);

  // 3) manual refresh
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (ownerId) {
        const list = await getRequestsByOwner(ownerId).catch(() => []);
        const arr = Array.isArray(list) ? list : [];
        const cleaned = arr.filter((r) => normalizeStatus(r?.status) !== "deleted");
        setRows(cleaned);
      }
    } finally {
      setTimeout(() => setRefreshing(false), 250);
    }
  }, [ownerId]);

  // 4) sort + filter (fjern reviewed + deleted)
  const sorted = useMemo(() => {
    if (!Array.isArray(rows)) return null;

    const keep = rows.filter(
      (r) => normalizeStatus(r?.status) !== "deleted" && !isReviewed(r)
    );

    keep.sort(
      (a, b) =>
        Math.max(ts(b.updated_at), ts(b.acceptedAt), ts(b.created_at)) -
        Math.max(ts(a.updated_at), ts(a.acceptedAt), ts(a.created_at))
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

  // 5) normalize til tiles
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

        const priceLabel =
          Number.isFinite(accepted) && accepted > 0 ? DKK(accepted) : DKK(budget);

        // image (forsøg alle felt-navne)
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

  // 6) grupper som mekaniker (kategori -> horizontal)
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
  const openBids = useCallback(
    (jobId) => navigation.navigate("RequestBids", { jobId }),
    [navigation]
  );

  const openDetail = useCallback(
    (jobId) => navigation.navigate("JobDetail", { jobId, viewAs: "owner" }),
    [navigation]
  );

  const openChat = useCallback(
    (job) => {
      const ownerId = job?.owner_id;
      const providerId =
        job?.acceptedProviderId ??
        job?.accepted_provider_id ??
        job?.provider_id ??
        null;

      if (!ownerId || !providerId) {
        return Alert.alert(
          "Chat ikke tilgængelig",
          "Chatten er først tilgængelig, når opgaven er tildelt."
        );
      }

      navigation.navigate("Chat", {
        jobId: job.id,
        ownerId,
        providerId,
        otherName: "Mekaniker",
      });
    },
    [navigation]
  );

  const goToPayment = useCallback(
    (job) => {
      const providerId =
        job?.acceptedProviderId ??
        job?.accepted_provider_id ??
        job?.provider_id ??
        null;

      const amount = Number(job?.acceptedPrice ?? job?.accepted_price ?? 0);

      if (!providerId || !Number.isFinite(amount) || amount <= 0) {
        return Alert.alert("Manglende info", "Betaling kan ikke åbnes – mangler pris eller mekaniker.");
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
      const providerId =
        job?.acceptedProviderId ??
        job?.accepted_provider_id ??
        job?.provider_id ??
        null;

      if (!providerId) return Alert.alert("Manglende info", "Mangler mekaniker på opgaven.");

      navigation.navigate("LeaveReview", {
        jobId: job.id,
        providerId,
        ownerId: job.owner_id,
      });
    },
    [navigation]
  );

  // ---------- Loading ----------
  if (rows === null) {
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
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.topRow}>
            <View style={styles.topRowSpacer} />
            <Text style={styles.headerTitle}>Mine opgaver</Text>
            <View style={styles.topRowSpacer} />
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
                    <OwnerJobTile
                      styles={styles}
                      job={item}
                      tab={tab}
                      onPress={() => openDetail(item.id)}
                      onSeeBids={() => openBids(item.id)}
                      onChat={() => openChat(item)}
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
