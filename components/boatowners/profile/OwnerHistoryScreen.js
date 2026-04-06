// components/boatowners/OwnerHistoryScreen.js
import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useNavigation } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import { getCachedCategoryLabel, resolveCanonicalCategoryFields } from "../../../services/categories";
import { listenOwnerRequestsSafe } from "../../../services/requestsService";
import { getReviewEligibilityFromJob } from "../../../lib/reviews/reviewRules";
import styles from "../../../styles/boatowners/profile/ownerHistoryStyles";
import ScreenLoader from "../../shared/ScreenLoader";
import DinghyAlert from "../../../services/DinghyAlert";

/* ------- Helpers ------- */
const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";

/* Firestore Timestamp / ISO / Date / ms -> ms */
const toMs = (v) => {
  if (!v) return 0;
  try {
    if (typeof v?.toMillis === "function") return v.toMillis();
    if (typeof v?.toDate === "function") return v.toDate().getTime() || 0;
    const d = v instanceof Date ? v : new Date(v);
    const t = d.getTime();
    return Number.isFinite(t) ? t : 0;
  } catch {
    return 0;
  }
};

/* Normaliser status (accepter både engelsk og dansk) */
function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["open", "åben", "aaben", "aben"].includes(s)) return "open";
  if (["assigned", "tildelt"].includes(s)) return "assigned";
  if (["in_progress", "in-progress", "i_gang", "i-gang", "igang"].includes(s))
    return "in_progress";
  if (["completed", "done", "closed", "afsluttet"].includes(s)) return "completed";
  if (["paid", "betalt"].includes(s)) return "paid";
  if (["reviewed", "anmeldt"].includes(s)) return "reviewed";
  return "open";
}

/* Dansk label + farver til pillen */
function statusDisplay(raw) {
  const slug = normalizeStatus(raw);
  switch (slug) {
    case "completed":
      return { label: "Afsluttet", bg: "#EAF3FF", fg: "#0B5FA5" };
    case "paid":
      return { label: "Betalt", bg: "#E6F0FF", fg: "#0A63F6" };
    case "reviewed":
      return { label: "Anmeldt", bg: "#EEF2F7", fg: "#64748B" };
    default:
      return { label: "Ukendt", bg: "#F1F5F9", fg: "#475569" };
  }
}

/** ✅ Robust review-detektion (uanset om DB status blev opdateret) */
function isJobReviewed(job) {
  if (!job) return false;

  const direct =
    job?.isReviewed ||
    job?.reviewGiven ||
    job?.review_given ||
    false;

  const joined =
    Array.isArray(job?.reviews) ? job.reviews.length > 0 : false;

  return !!(direct || joined);
}

function getJobTitle(job) {
  const payload = job?.payload && typeof job.payload === "object" ? job.payload : null;
  const categoryFields = resolveCanonicalCategoryFields({
    category_key: job?.category_key ?? payload?.category_key ?? payload?.categoryKey,
    service_type: job?.service_type ?? payload?.service_type ?? payload?.serviceType,
  });
  const categoryLabel = categoryFields.categoryKey
    ? getCachedCategoryLabel(categoryFields.categoryKey)
    : null;

  return (
    job?.service_name ||
    job?.serviceName ||
    job?.title ||
    payload?.title ||
    categoryLabel ||
    job?.category_key ||
    job?.service_type ||
    "Serviceopgave"
  );
}

export default function OwnerHistoryScreen() {
  const navigation = useNavigation();

  const [uid, setUid] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  /* Hent uid via Supabase auth */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!alive) return;
        setUid(data?.user?.id || null);
      } catch {
        if (!alive) return;
        setUid(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /* Lyt til ownerens requests (Supabase service layer) */
  useEffect(() => {
    if (!uid) {
      setRows([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const unsub = listenOwnerRequestsSafe(
      uid,
      (list) => {
        setRows(list || []);
        setLoading(false);
      },
      () => setLoading(false)
    );

    return () => unsub?.();
  }, [uid]);

  /* Kun historik: afsluttet/betalt/anmeldt */
  const items = useMemo(() => {
    const arr = (rows || []).filter((r) => {
      const slug = normalizeStatus(r?.status);
      // behold også reviewed her (hvis status faktisk blev sat)
      return ["completed", "paid", "reviewed"].includes(slug);
    });

    const score = (x) =>
      Math.max(
        toMs(x?.updated_at),
        toMs(x?.completedAt),
        toMs(x?.payment?.succeededAt),
        toMs(x?.created_at)
      );

    // ✅ Sortér anmeldte nederst
    return arr.sort((a, b) => {
      const ar = isJobReviewed(a) ? 1 : 0;
      const br = isJobReviewed(b) ? 1 : 0;
      if (ar !== br) return ar - br; // ikke-anmeldt først, anmeldt sidst
      return score(b) - score(a); // nyeste først indenfor samme gruppe
    });
  }, [rows]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 400);
  }, []);

  const goToPayment = useCallback(
    (job) => {
      try {
        const providerId = job?.acceptedProviderId || job?.accepted_provider_id || null;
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
      } catch (e) {
        DinghyAlert.show("Fejl", e?.message || "Kunne ikke åbne betaling.", { type: "danger" });
      }
    },
    [navigation]
  );

  const goToReview = useCallback(
    (job) => {
      navigation.navigate("LeaveReview", {
        jobId: job.id,
        providerId: job?.acceptedProviderId || job?.accepted_provider_id,
        ownerId: job.owner_id,
      });
    },
    [navigation]
  );

  if (loading) {
    return <ScreenLoader message="Henter historik…" />;
  }

  if (items.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Afsluttede opgaver</Text>
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Ingen afsluttede opgaver endnu.</Text>
        </View>
      </View>
    );
  }

  const StatusPill = ({ status }) => {
    const { label, bg, fg } = statusDisplay(status);
    return (
      <View style={[styles.pillWrap, { backgroundColor: bg }]}>
        <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
      </View>
    );
  };

  const Card = ({ job }) => {
    const slug = normalizeStatus(job?.status);

    const reviewed = isJobReviewed(job);

    // Betalt hvis status siger paid eller payment har succeededAt
    const isPaid = slug === "paid" || !!job?.payment?.succeededAt;

    const providerId = job?.acceptedProviderId || job?.accepted_provider_id || null;
    const acceptedPrice = Number(job?.acceptedPrice ?? job?.accepted_price ?? job?.price ?? 0);

    const canPay =
      slug === "completed" &&
      !isPaid &&
      !!providerId &&
      Number.isFinite(acceptedPrice) &&
      acceptedPrice > 0;

    const reviewEligibility = getReviewEligibilityFromJob(job, {
      ownerId: uid || job?.owner_id,
      providerId,
      hasExistingReview: reviewed,
    });
    const canReview = !reviewed && reviewEligibility.allowed;

    // ✅ Override pill-status: hvis reviewed → vis "Anmeldt" selvom DB stadig siger "paid"
    const pillStatus = reviewed ? "reviewed" : job?.status;

    return (
      <View style={styles.card}>
        {/* Titel + status-pill */}
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>
            {getJobTitle(job)}
          </Text>
          <StatusPill status={pillStatus} />
        </View>

        {/* Pris-linje */}
        <View style={styles.metaRowTop}>
          {Number.isFinite(acceptedPrice) && acceptedPrice > 0 ? (
            <Text style={styles.price}>{DKK(acceptedPrice)}</Text>
          ) : null}
        </View>

        {/* Under status: "Betaling registreret" hvis betalt */}
        {isPaid && (
          <View style={styles.metaBelowStatus}>
            <Text style={styles.badgePaid}>Betaling registreret</Text>
          </View>
        )}

        {/* Knapper */}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={() => navigation.navigate("JobDetail", { jobId: job.id, viewAs: "owner" })}
            style={styles.btnSecondary}
          >
            <Text style={styles.btnSecondaryText}>Detaljer</Text>
          </TouchableOpacity>

          {canPay ? (
            <TouchableOpacity onPress={() => goToPayment(job)} style={styles.btnPrimary}>
              <Text style={styles.btnPrimaryText}>Betal nu ({DKK(acceptedPrice)})</Text>
            </TouchableOpacity>
          ) : null}

          {!canPay && canReview ? (
            <TouchableOpacity onPress={() => goToReview(job)} style={styles.btnOutline}>
              <Text style={styles.btnOutlineText}>Anmeld mekaniker</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Afsluttede opgaver</Text>
      <FlatList
        data={items}
        keyExtractor={(it) => String(it.id)}
        renderItem={({ item }) => <Card job={item} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.listContent}
      />
    </View>
  );
}
