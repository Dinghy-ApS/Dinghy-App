import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { useNavigation } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import styles from "../../../styles/boatowners/requests/requestsStyles";
import { getAvailableServices } from "../../../services/providersService";
import {
  listenOwnerRequestsSafe,
  getRequestsByOwner,
} from "../../../services/requestsService";

/* ---------- Helpers ---------- */
const ts = (v) => {
  if (!v) return 0;
  try {
    if (typeof v === "string") {
      const t = new Date(v).getTime();
      return Number.isFinite(t) ? t : 0;
    }
    if (v instanceof Date) {
      const t = v.getTime();
      return Number.isFinite(t) ? t : 0;
    }
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    return 0;
  } catch {
    return 0;
  }
};

const DKK = (n) =>
  typeof n === "number" && Number.isFinite(n)
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(n)
    : "—";

/* Deadlines -> dansk label */
const deadlineLabel = (req) => {
  const t = req?.deadlineType;
  if (!t || t === "Fleksibel") return "Fleksibel";

  try {
    const raw = req?.deadline;
    const d =
      raw instanceof Date
        ? raw
        : typeof raw === "string"
        ? new Date(raw)
        : raw?.toDate
        ? raw.toDate()
        : new Date(raw);

    if (!(d instanceof Date) || isNaN(d)) return t;

    const dateStr = d.toLocaleDateString("da-DK");
    return t === "Før Dato" ? `Senest ${dateStr}` : `${dateStr}`;
  } catch {
    return t;
  }
};

/* ---------- Status: normalisering + danske labels ---------- */
function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  // engelske varianter
  if (["open"].includes(s)) return "open";
  if (["assigned"].includes(s)) return "assigned";
  if (["in_progress", "in-progress"].includes(s)) return "in_progress";
  if (["completed"].includes(s)) return "completed";
  if (["paid"].includes(s)) return "paid";
  if (["reviewed"].includes(s)) return "reviewed";
  // danske varianter
  if (["åben", "aben", "aaben"].includes(s)) return "open";
  if (["tildelt"].includes(s)) return "assigned";
  if (["i_gang", "i-gang", "igang"].includes(s)) return "in_progress";
  if (["afsluttet"].includes(s)) return "completed";
  if (["betalt"].includes(s)) return "paid";
  if (["anmeldt"].includes(s)) return "reviewed";
  return "open";
}

function statusDisplay(raw) {
  const slug = normalizeStatus(raw);
  switch (slug) {
    case "open":
      return { label: "Åben", styleKey: "open" };
    case "assigned":
      return { label: "Tildelt", styleKey: "assigned" };
    case "in_progress":
      return { label: "I gang", styleKey: "in_progress" };
    case "completed":
      return { label: "Afsluttet (afventer betaling)", styleKey: "completed" };
    case "paid":
      return { label: "Betalt (afventer anmeldelse)", styleKey: "paid" };
    case "reviewed":
      return { label: "Afsluttet & anmeldt", styleKey: "reviewed" };
    default:
      return { label: "Ukendt", styleKey: "unknown" };
  }
}

/** Bud er accepteret/tildelt -> vis “tildelt”-tekster */
const isAwardedStatus = (status) => {
  const slug = normalizeStatus(status);
  return ["assigned", "in_progress", "completed", "paid"].includes(slug);
};

/* ---------- Review detection (samme idé som OwnerHistoryScreen) ---------- */
function isJobReviewed(job) {
  if (!job) return false;

  const direct =
    job?.isReviewed === true ||
    job?.reviewGiven === true ||
    job?.review_given === true ||
    job?.__hasReview === true;

  const joined = Array.isArray(job?.reviews) ? job.reviews.length > 0 : false;

  // fallback: hvis status faktisk er sat (sjældent hos jer)
  const statusReviewed = normalizeStatus(job?.status) === "reviewed";

  return !!(direct || joined || statusReviewed);
}

/* ---------- Service katalog helpers ---------- */
function flattenLeaves(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const n of nodes) {
    if (Array.isArray(n?.children) && n.children.length) {
      flattenLeaves(n.children, acc);
    } else if (n?.id && n?.name) {
      acc.push({ id: String(n.id), name: String(n.name) });
    }
  }
  return acc;
}

/* ---------- Supabase helpers ---------- */
async function fetchBidsCount(jobId) {
  const { count, error } = await supabase
    .from("bids")
    .select("id", { head: true, count: "exact" })
    .eq("service_request_id", jobId);

  if (error) throw error;
  return Number(count) || 0;
}

export default function RequestsScreen() {
  const navigation = useNavigation();

  const [rows, setRows] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [serviceNameById, setServiceNameById] = useState({});
  const [ownerId, setOwnerId] = useState(null);

  const bidUnsubsRef = useRef(new Map());
  const stopBidsWatchRef = useRef(null);

  /* Hent ownerId (supabase auth) */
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

  /* Hent service-katalog (id -> name) */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const catalog = await getAvailableServices().catch(() => []);
        const leaves = flattenLeaves(Array.isArray(catalog) ? catalog : []);
        const map = {};
        for (const l of leaves) map[l.id] = l.name;
        if (alive) setServiceNameById(map);
      } catch {
        if (alive) setServiceNameById({});
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const serviceTitle = useCallback(
    (item) =>
      item?.service_name ||
      item?.serviceName ||
      serviceNameById[item?.service_type] ||
      item?.service_type ||
      "Serviceopgave",
    [serviceNameById]
  );

  /**
   * ✅ VIGTIGT FIX:
   * Brug samme “owner requests” listener som OwnerHistoryScreen
   * - den enrich’er rows med isReviewed/reviewGiven baseret på reviews-tabellen
   * - og den lytter også på reviews realtime, så listen opdaterer når der anmeldes
   */
  useEffect(() => {
    // cleanup bids watchers + watchBidsForJobs
    const cleanup = () => {
      bidUnsubsRef.current.forEach((u) => u?.());
      bidUnsubsRef.current.clear();

      stopBidsWatchRef.current?.();
      stopBidsWatchRef.current = null;
    };

    if (!ownerId) {
      cleanup();
      setRows([]);
      return;
    }

    setRows(null);

    const unsub = listenOwnerRequestsSafe(
      ownerId,
      (list) => {
        setRows(Array.isArray(list) ? list : []);
      },
      (err) => {
        console.warn("listenOwnerRequestsSafe fejl:", err?.message || err);
        setRows([]);
      }
    );

    return () => {
      cleanup();
      unsub?.();
    };
  }, [ownerId]);

  /* Lyt til antal bud pr. request (UI badge) */
  useEffect(() => {
    if (!Array.isArray(rows)) return;

    const next = new Map(bidUnsubsRef.current);

    rows.forEach((r) => {
      if (!r?.id) return;
      if (!next.has(r.id)) {
        let alive = true;

        const refreshCount = async () => {
          try {
            const n = await fetchBidsCount(r.id);
            if (!alive) return;
            setRows((prev) =>
              Array.isArray(prev)
                ? prev.map((it) => (it.id === r.id ? { ...it, bidsCount: n } : it))
                : prev
            );
          } catch {
            // ignorer
          }
        };

        refreshCount();

        const ch = supabase
          .channel(`bids_count_${r.id}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "bids",
              filter: `service_request_id=eq.${r.id}`,
            },
            () => refreshCount()
          )
          .subscribe();

        const unsub = () => {
          alive = false;
          supabase.removeChannel(ch);
        };

        next.set(r.id, unsub);
      }
    });

    // oprydning for fjernede jobs
    for (const [jobId, u] of next.entries()) {
      if (!rows.find((x) => x.id === jobId)) {
        u?.();
        next.delete(jobId);
      }
    }

    bidUnsubsRef.current = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows?.length]);

  /* Start/Genstart lokal-notifikations-watcher for aktive jobs (safe-guard) */
  useEffect(() => {
    if (!Array.isArray(rows)) return;

    const activeJobIds = rows
      .filter((r) => !isJobReviewed(r) && normalizeStatus(r?.status) !== "completed")
      .map((r) => r.id);

    stopBidsWatchRef.current?.();
    stopBidsWatchRef.current = null;

    if (typeof globalThis?.watchBidsForJobs === "function") {
      stopBidsWatchRef.current =
        activeJobIds.length > 0 ? globalThis.watchBidsForJobs(activeJobIds) : null;
    }
  }, [rows?.map?.((r) => `${r.id}|${r.status}|${r.isReviewed ? 1 : 0}`).join(",")]);

  /**
   * ✅ Her filtrerer vi rigtigt:
   * Fjern fra RequestsScreen hvis job er anmeldt (via reviews),
   * uanset hvad service_requests.status siger.
   */
  const items = useMemo(() => {
    if (!Array.isArray(rows)) return null;

    const filtered = rows.filter((r) => !isJobReviewed(r));

    filtered.sort(
      (a, b) =>
        Math.max(ts(b.updated_at), ts(b.created_at)) -
        Math.max(ts(a.updated_at), ts(a.created_at))
    );

    return filtered;
  }, [rows]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (ownerId) {
        const list = await getRequestsByOwner(ownerId).catch(() => []);
        setRows(Array.isArray(list) ? list : []);
      }
    } finally {
      setTimeout(() => setRefreshing(false), 300);
    }
  }, [ownerId]);

  const renderStatusChip = (status) => {
    const { label, styleKey } = statusDisplay(status);
    const key = `st_${styleKey}`;
    return (
      <View style={[styles.statusChip, styles[key] || styles.st_unknown]}>
        <Text style={styles.statusChipText}>{label}</Text>
      </View>
    );
  };

  const renderItem = ({ item }) => {
    const bidsCount = Number(item?.bidsCount) || 0;
    const loc = item?.location?.label || "";
    const awarded = isAwardedStatus(item?.status);

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => navigation.navigate("RequestBids", { jobId: item.id })}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{serviceTitle(item)}</Text>
          {renderStatusChip(item?.status)}
        </View>

        {!!item?.description && (
          <Text style={styles.description} numberOfLines={3}>
            {item.description}
          </Text>
        )}

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Budget</Text>
          <Text style={styles.metaValue}>{DKK(Number(item?.budget))}</Text>
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Deadline</Text>
          <Text style={styles.metaValue}>{deadlineLabel(item)}</Text>
        </View>

        {loc ? (
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Placering</Text>
            <Text style={styles.metaValue} numberOfLines={1}>
              {loc}
            </Text>
          </View>
        ) : null}

        <View style={styles.footerRow}>
          <Text style={styles.bidsText}>
            {awarded
              ? "Bud accepteret – tildelt"
              : bidsCount > 0
              ? bidsCount === 1
                ? "1 bud"
                : `${bidsCount} bud`
              : "Ingen bud endnu"}
          </Text>
          <Text style={styles.link}>{awarded ? "Se buddet ›" : "Se bud ›"}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  if (items === null) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Du har ingen opgaver lige nu.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Mine serviceopgaver</Text>
      <FlatList
        data={items}
        keyExtractor={(it) => String(it.id)}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingBottom: 16 }}
      />
    </View>
  );
}
