// components/boatowners/requests/OwnerJobsScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  SectionList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import styles from "../../../styles/boatowners/requests/ownerJobsStyles";
import { listenOwnerRequestsSafe, getRequestsByOwner } from "../../../services/requestsService";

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

function statusDisplay(raw) {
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
    case "deleted":
      return { label: "Slettet", key: "deleted" };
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

/** location kan være jsonb object eller string – vi gør den robust */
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

/* ---------- Component ---------- */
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

        // ✅ FILTER: deleted jobs skal aldrig ses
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

        // ✅ FILTER: deleted jobs skal aldrig ses
        const cleaned = arr.filter((r) => normalizeStatus(r?.status) !== "deleted");
        setRows(cleaned);
      }
    } finally {
      setTimeout(() => setRefreshing(false), 250);
    }
  }, [ownerId]);

  // 4) sort + filter
  const sorted = useMemo(() => {
    if (!Array.isArray(rows)) return null;

    // ✅ fjern reviewed + deleted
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

  const sections = useMemo(() => {
    const list = tab === "open" ? openJobs : activeJobs;

    if (tab === "open") return [{ title: "Åbne opgaver", data: list }];

    const buckets = { assigned: [], in_progress: [], completed: [], paid: [] };

    for (const j of list) {
      const s = normalizeStatus(j.status);
      if (buckets[s]) buckets[s].push(j);
      else buckets.assigned.push(j);
    }

    const result = [];
    if (buckets.in_progress.length) result.push({ title: "I gang", data: buckets.in_progress });
    if (buckets.assigned.length) result.push({ title: "Tildelt", data: buckets.assigned });
    if (buckets.completed.length) result.push({ title: "Afsluttet", data: buckets.completed });
    if (buckets.paid.length) result.push({ title: "Betalt", data: buckets.paid });

    return result.length ? result : [{ title: "Igangværende", data: [] }];
  }, [tab, openJobs, activeJobs]);

  // ---------- Actions ----------
  const openChat = useCallback(
    (job) => {
      const ownerId = job?.owner_id;
      const providerId = job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;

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

  const openDetail = useCallback(
    (job) => navigation.navigate("JobDetail", { jobId: job.id, viewAs: "owner" }),
    [navigation]
  );

  const goToPayment = useCallback(
    (job) => {
      const providerId = job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;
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
      const providerId = job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;
      if (!providerId) return Alert.alert("Manglende info", "Mangler mekaniker på opgaven.");

      navigation.navigate("LeaveReview", {
        jobId: job.id,
        providerId,
        ownerId: job.owner_id,
      });
    },
    [navigation]
  );

  // ---------- Render ----------
  const renderCard = ({ item: job }) => {
    const st = statusDisplay(job?.status);
    const slug = normalizeStatus(job?.status);

    const acceptedPrice = Number(job?.acceptedPrice ?? job?.accepted_price ?? NaN);
    const isPaid = slug === "paid" || !!job?.payment?.succeededAt;

    const canPay =
      slug === "completed" &&
      !isPaid &&
      Number.isFinite(acceptedPrice) &&
      acceptedPrice > 0;

    const canReview =
      isPaid &&
      !job?.reviewGiven &&
      !job?.review_given &&
      !job?.isReviewed;

    const isOpen = slug === "open";

    const locationLabel = getLocationLabel(job);

    return (
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.cardHeader}>
          <View style={styles.serviceIconWrap}>
            <Ionicons name="construct-outline" size={16} color={styles._iconPrimary.color} />
          </View>

          <Text style={styles.cardTitle} numberOfLines={1}>
            {serviceTitle(job)}
          </Text>

          <View style={[styles.chip, styles[`chip_${st.key}`] || styles.chip_unknown]}>
            <View style={[styles.chipDot, styles[`chipDot_${st.key}`] || styles.chipDot_unknown]} />
            <Text style={styles.chipText}>{st.label}</Text>
          </View>
        </View>

        {!!job?.description && (
          <Text style={styles.cardDesc} numberOfLines={3}>
            {job.description}
          </Text>
        )}

        {/* Meta */}
        <View style={styles.metaRow}>
          <View style={styles.metaLeft}>
            <Ionicons name="cash-outline" size={16} color={styles._iconMuted.color} />
            <Text style={styles.metaLabel}>Budget</Text>
          </View>
          <Text style={styles.metaValue}>{DKK(job?.budget)}</Text>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaLeft}>
            <Ionicons name="calendar-outline" size={16} color={styles._iconMuted.color} />
            <Text style={styles.metaLabel}>Deadline</Text>
          </View>
          <Text style={styles.metaValue}>{deadlineLabel(job)}</Text>
        </View>

        {!!locationLabel && (
          <View style={styles.metaRow}>
            <View style={styles.metaLeft}>
              <Ionicons name="location-outline" size={16} color={styles._iconMuted.color} />
              <Text style={styles.metaLabel}>Placering</Text>
            </View>
            <Text style={styles.metaValue} numberOfLines={1}>
              {locationLabel}
            </Text>
          </View>
        )}

        {isOpen ? (
          <TouchableOpacity
            style={styles.btnPrimaryLarge}
            onPress={() => navigation.navigate("RequestBids", { jobId: job.id })}
            activeOpacity={0.9}
          >
            <View style={styles.btnContent}>
              <Ionicons name="pricetags-outline" size={18} color={styles._iconOnPrimary.color} />
              <Text style={styles.btnPrimaryText}>Se bud</Text>
              <Ionicons name="chevron-forward" size={18} color={styles._iconOnPrimary.color} />
            </View>
          </TouchableOpacity>
        ) : (
          <>
            <View style={styles.actionsRow}>
              <TouchableOpacity onPress={() => openDetail(job)} style={styles.btnDark} activeOpacity={0.9}>
                <View style={styles.btnContent}>
                  <Ionicons name="document-text-outline" size={18} color={styles._iconOnDark.color} />
                  <Text style={styles.btnDarkText}>Detaljer</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => openChat(job)} style={styles.btnPrimary} activeOpacity={0.9}>
                <View style={styles.btnContent}>
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={18}
                    color={styles._iconOnPrimary.color}
                  />
                  <Text style={styles.btnPrimaryText}>Åbn chat</Text>
                </View>
              </TouchableOpacity>
            </View>

            {canPay && (
              <TouchableOpacity onPress={() => goToPayment(job)} style={styles.btnPrimaryLarge} activeOpacity={0.9}>
                <View style={styles.btnContent}>
                  <Ionicons name="card-outline" size={18} color={styles._iconOnPrimary.color} />
                  <Text style={styles.btnPrimaryText}>
                    Betal nu ({DKK(acceptedPrice)})
                  </Text>
                </View>
              </TouchableOpacity>
            )}

            {canReview && (
              <TouchableOpacity onPress={() => openReview(job)} style={styles.btnSuccess} activeOpacity={0.9}>
                <View style={styles.btnContent}>
                  <Ionicons name="star-outline" size={18} color={styles._iconOnPrimary.color} />
                  <Text style={styles.btnSuccessText}>Giv anmeldelse</Text>
                </View>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    );
  };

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
    <View style={styles.container}>
      <Text style={styles.title}>Mine opgaver</Text>

      {/* Segment */}
      <View style={styles.segment}>
        <TouchableOpacity
          style={[styles.segmentBtn, tab === "open" && styles.segmentBtnActive]}
          onPress={() => setTab("open")}
          activeOpacity={0.85}
        >
          <Text style={[styles.segmentText, tab === "open" && styles.segmentTextActive]}>
            Åbne ({openJobs.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.segmentBtn, tab === "active" && styles.segmentBtnActive]}
          onPress={() => setTab("active")}
          activeOpacity={0.85}
        >
          <Text style={[styles.segmentText, tab === "active" && styles.segmentTextActive]}>
            I gang ({activeJobs.length})
          </Text>
        </TouchableOpacity>
      </View>

      {isEmptyOpen ? (
        <View style={styles.emptyCard}>
          <Ionicons name="file-tray-outline" size={34} color={styles._iconMuted.color} />
          <Text style={styles.emptyText}>Du har ingen åbne opgaver lige nu.</Text>
        </View>
      ) : isEmptyActive ? (
        <View style={styles.emptyCard}>
          <Ionicons name="time-outline" size={34} color={styles._iconMuted.color} />
          <Text style={styles.emptyText}>Du har ingen igangværende opgaver lige nu.</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(it) => String(it.id)}
          renderItem={renderCard}
          renderSectionHeader={({ section }) =>
            section?.title ? <Text style={styles.sectionTitle}>{section.title}</Text> : null
          }
          ItemSeparatorComponent={() => <View style={styles.itemSeparator} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
        />
      )}
    </View>
  );
}
