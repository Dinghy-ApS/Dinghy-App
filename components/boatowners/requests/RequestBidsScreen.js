// components/boatowners/requests/RequestBidsScreen.js
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Modal,
  Pressable,
} from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";


import { supabase } from "../../../supabase";
import { getAvailableServices } from "../../../services/providersService";
import { softDeleteServiceRequest, rejectBid } from "../../../services/requestsService";
import { recommendBid } from "../../../utils/recommendation/recommendation";
import styles, { sx } from "../../../styles/boatowners/requests/requestBidsStyles";

// ✅ Genbrug RequestImage (samme som mekaniker bruger)
import RequestImage from "../../mechanics/requests/RequestImage";

/* ---------- helpers ---------- */
const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";

const toMs = (v) => {
  if (!v) return 0;
  try {
    const t = new Date(v).getTime();
    return Number.isFinite(t) ? t : 0;
  } catch {
    return 0;
  }
};

const fmtDate = (iso) => {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const date = d.toLocaleDateString("da-DK");
    const time = d.toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" });
    return `${date} kl. ${time}`;
  } catch {
    return "";
  }
};

function emailToPrettyName(email) {
  if (!email || typeof email !== "string") return "";
  const local = email.split("@")[0] || "";
  if (!local) return "";
  const cleaned = local
    .replaceAll(".", " ")
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .trim();
  if (!cleaned) return "";
  return cleaned
    .split(" ")
    .filter(Boolean)
    .map((w) => w.slice(0, 1).toUpperCase() + w.slice(1))
    .join(" ");
}

function initialsFromName(name) {
  const s = String(name || "").trim();
  if (!s) return "M";
  const parts = s.split(" ").filter(Boolean);
  const chars = parts.slice(0, 2).map((x) => x[0]?.toUpperCase()).filter(Boolean);
  return chars.join("") || "M";
}

const deadlineLabel = (req) => {
  const t = req?.deadline_type ?? req?.deadlineType;
  if (!t || String(t).toLowerCase().includes("fleks")) return "Fleksibel";

  try {
    const raw = req?.deadline_at ?? req?.deadline;
    const d =
      raw instanceof Date
        ? raw
        : typeof raw === "string"
        ? new Date(raw)
        : raw?.toDate
        ? raw.toDate()
        : new Date(raw);

    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return String(t);
    const dateStr = d.toLocaleDateString("da-DK");
    const lower = String(t).toLowerCase();
    if (lower.includes("før") || lower.includes("senest")) return `Senest ${dateStr}`;
    return dateStr;
  } catch {
    return String(t);
  }
};

/* ---------- Stars ---------- */
function Stars({ rating }) {
  const r = Number(rating || 0);
  if (!r) return <Text style={sx.ratingMuted}>—</Text>;

  const full = Math.floor(r);
  const half = r - full >= 0.5;

  return (
    <Text style={sx.ratingText}>
      {`${"★".repeat(full)}${half ? "½" : ""}`}{" "}
      <Text style={sx.ratingSub}>{`(${r.toFixed(1)})`}</Text>
    </Text>
  );
}

/* ---------- status helpers ---------- */
function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["open"].includes(s)) return "open";
  if (["assigned"].includes(s)) return "assigned";
  if (["in_progress", "in-progress"].includes(s)) return "in_progress";
  if (["completed"].includes(s)) return "completed";
  if (["paid"].includes(s)) return "paid";
  if (["reviewed"].includes(s)) return "reviewed";
  if (["deleted"].includes(s)) return "deleted";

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
      return { label: "Åben", styleKey: "open" };
    case "assigned":
      return { label: "Tildelt", styleKey: "assigned" };
    case "in_progress":
      return { label: "I gang", styleKey: "in_progress" };
    case "completed":
      return { label: "Afsluttet", styleKey: "completed" };
    case "paid":
      return { label: "Betalt", styleKey: "paid" };
    case "reviewed":
      return { label: "Anmeldt", styleKey: "reviewed" };
    default:
      return { label: "Ukendt", styleKey: "unknown" };
  }
}

/* ---------- service catalog helpers ---------- */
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

/* ---------- Supabase hydration (MINIMAL SELECT-friendly) ---------- */
function hydrateRequest(row) {
  if (!row) return null;

  return {
    ...row,
    // kompat-lag:
    imageUrl: row.image_url ?? null,
  };
}

function hydrateBid(row) {
  if (!row) return null;
  const status = String(row.status || "active").toLowerCase();
  return { ...row, status, accepted: status === "accepted" };
}

async function getServiceRequest(jobId) {
  const { data, error } = await supabase
    .from("service_requests")
    .select(
      `
      id,
      status,
      service_type,
      service_name,
      title,
      description,
      budget,
      deadline_type,
      deadline_at,
      image_url,
      location,
      accepted_bid_id,
      accepted_provider_id,
      accepted_price,
      accepted_at,
      bids_count,
      created_at,
      updated_at
    `
    )
    .eq("id", jobId)
    .maybeSingle();

  if (error) throw error;
  return hydrateRequest(data);
}

/**
 * Live listener på bids – vi henter KUN active + accepted
 * (rejected/withdrawn vises aldrig)
 */
function listenBids(jobId, callback) {
  let alive = true;

  const fetchOnce = async () => {
    try {
      const { data, error } = await supabase
        .from("bids")
        .select("id,service_request_id,provider_id,price,message,status,created_at,updated_at")
        .eq("service_request_id", jobId)
        .in("status", ["active", "accepted"])
        .order("created_at", { ascending: false });

      if (!alive) return;
      if (error) throw error;

      callback?.((data || []).map(hydrateBid));
    } catch {
      if (alive) callback?.([]);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`bids_${jobId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "bids", filter: `service_request_id=eq.${jobId}` },
      () => fetchOnce()
    )
    .subscribe();

  return () => {
    alive = false;
    supabase.removeChannel(channel);
  };
}

/* ---------- accept bid (robust) ---------- */
async function acceptBidSafe(jobId, bidId) {
  // 1) Prøv RPC først
  const { data, error } = await supabase.rpc("accept_bid", { p_bid_id: bidId });
  if (!error) return data;

  // 2) Fallback (client-side)
  const { data: bid, error: bErr } = await supabase
    .from("bids")
    .select("id,service_request_id,provider_id,price,status")
    .eq("id", bidId)
    .eq("service_request_id", jobId)
    .maybeSingle();

  if (bErr) throw bErr;
  if (!bid) throw new Error("Bud findes ikke.");

  const providerId = bid.provider_id || null;
  const price = Number(bid.price);

  if (!providerId) throw new Error("Bud mangler provider_id.");
  if (!Number.isFinite(price) || price <= 0) throw new Error("Bud mangler gyldig pris.");

  const acceptedAtIso = new Date().toISOString();

  // opdater service_requests
  const { error: rErr } = await supabase
    .from("service_requests")
    .update({
      status: "assigned",
      provider_id: providerId,
      accepted_bid_id: bidId,
      accepted_provider_id: providerId,
      accepted_price: price,
      accepted_at: acceptedAtIso,
      updated_at: acceptedAtIso,
    })
    .eq("id", jobId);

  if (rErr) throw rErr;

  // opdater bids
  const { error: accErr } = await supabase.from("bids").update({ status: "accepted" }).eq("id", bidId);
  if (accErr) throw accErr;

  await supabase
    .from("bids")
    .update({ status: "rejected" })
    .eq("service_request_id", jobId)
    .neq("id", bidId)
    .eq("status", "active");

  return true;
}

/* ---------------------------------------------------------
   ✅ Provider fetch (KORREKT ift. din SQL)
   bids.provider_id → profiles.id
   providers.profile_id → profiles.id
--------------------------------------------------------- */
async function fetchProvidersMap(profileIds) {
  const ids = Array.from(new Set((profileIds || []).filter(Boolean).map(String)));
  if (!ids.length) return new Map();

  // ✅ 1) Prøv RPC (bypasser profiles-RLS korrekt)
  const { data, error } = await supabase.rpc("get_provider_public_summaries", {
    p_profile_ids: ids,
  });

  if (!error && Array.isArray(data)) {
    const map = new Map();

    for (const row of data) {
      const id = String(row.profile_id);
      const name = row.company_name || row.full_name || "Mekaniker";

      map.set(id, {
        id,
        name,
        avgRating: Number(row.avg_rating || 0),
        reviewCount: Number(row.rating_count || 0),
      });
    }

    return map;
  }

  // ✅ 2) Fallback: providers (hvis RPC ikke findes endnu)
  const { data: provs } = await supabase
    .from("providers")
    .select("profile_id,company_name,rating,rating_sum,rating_count")
    .in("profile_id", ids);

  const map = new Map();
  for (const id of ids) {
    const p = (provs || []).find((x) => String(x.profile_id) === String(id));
    const direct = Number(p?.rating);
    const sum = Number(p?.rating_sum ?? 0);
    const cnt = Number(p?.rating_count ?? 0);

    map.set(String(id), {
      id: String(id),
      name: p?.company_name || "Mekaniker",
      avgRating: Number.isFinite(direct) ? direct : cnt > 0 ? sum / cnt : 0,
      reviewCount: cnt,
    });
  }

  return map;
}

/* ---------- component ---------- */
export default function RequestBidsScreen() {
  const navigation = useNavigation();
  const { params } = useRoute();
  const jobId = params?.jobId;

  const [job, setJob] = useState(null);
  const [bids, setBids] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [busy, setBusy] = useState(false);
  const [busyBidId, setBusyBidId] = useState(null);

  const [notice, setNotice] = useState("");

  const [serviceNameById, setServiceNameById] = useState({});
  const providerCache = useRef(new Map()); // provider_id -> summary

  // ✅ Bottom sheet
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedBid, setSelectedBid] = useState(null);

  // ✅ Custom header
  useEffect(() => {
    navigation?.setOptions?.({ headerShown: false });
  }, [navigation]);

  /* --- service catalog map --- */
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
      item?.title ||
      "Serviceopgave",
    [serviceNameById]
  );

  const acceptedBidId = useMemo(() => {
    const fromJob = job?.accepted_bid_id ?? null;
    const fromBids = bids.find((b) => b.accepted)?.id ?? null;
    return fromJob || fromBids;
  }, [job, bids]);

  const isNowAssigned = useMemo(() => {
    const st = normalizeStatus(job?.status || "open");
    return st !== "open" || !!acceptedBidId;
  }, [job, acceptedBidId]);

  // ✅ AI recommendation (kræver provider.name)
  const ai = useMemo(() => recommendBid(bids || []), [bids]);
  const recommendedId = ai?.bestId;

  // ✅ Sort: “Billigst først” (kan udvides senere)
  const sortedBids = useMemo(() => {
    const arr = [...(bids || [])];

    arr.sort((a, b) => {
      if (a.accepted && !b.accepted) return -1;
      if (!a.accepted && b.accepted) return 1;

      // anbefalet først (kun hvis ikke assigned endnu)
      if (!isNowAssigned) {
        if (a.id === recommendedId && b.id !== recommendedId) return -1;
        if (b.id === recommendedId && a.id !== recommendedId) return 1;
      }

      const ap = Number.isFinite(Number(a.price)) ? Number(a.price) : Number.POSITIVE_INFINITY;
      const bp = Number.isFinite(Number(b.price)) ? Number(b.price) : Number.POSITIVE_INFINITY;
      if (ap !== bp) return ap - bp;

      return toMs(b.created_at) - toMs(a.created_at);
    });

    return arr;
  }, [bids, recommendedId, isNowAssigned]);

  const visibleBids = useMemo(() => {
    if (isNowAssigned && acceptedBidId) {
      return sortedBids.filter((b) => b.accepted || b.id === acceptedBidId);
    }
    return sortedBids;
  }, [sortedBids, isNowAssigned, acceptedBidId]);

  const reloadJob = useCallback(async () => {
    if (!jobId) return;
    const req = await getServiceRequest(jobId).catch(() => null);
    if (req) setJob(req);
  }, [jobId]);

  const enrichBidsWithProviders = useCallback(async (list) => {
    const rows = Array.isArray(list) ? list : [];

    const ids = Array.from(
      new Set(rows.map((b) => b?.provider_id).filter(Boolean).map((x) => String(x)))
    );

    const missing = ids.filter((id) => !providerCache.current.has(id));
    if (missing.length) {
      const map = await fetchProvidersMap(missing);
      map.forEach((val, key) => providerCache.current.set(key, val));
    }

    return rows.map((b) => {
      const pid = b?.provider_id ? String(b.provider_id) : null;
      const s = pid ? providerCache.current.get(pid) : null;

      const name = s?.name || "Ukendt mekaniker";

      return {
        ...b,
        provider: {
          name,
          avgRating: s?.avgRating ?? 0,
          reviewCount: s?.reviewCount ?? 0,
        },
      };
    });
  }, []);

  /* Boot: hent job + lyt bids */
  useEffect(() => {
    if (!jobId) {
      Alert.alert("Fejl", "Mangler jobId – åbn opgaven igen fra oversigten.");
      return;
    }

    setLoading(true);
    let unsub = null;

    (async () => {
      try {
        await reloadJob();

        unsub = listenBids(jobId, async (list) => {
          try {
            const enriched = await enrichBidsWithProviders(list);
            setBids(enriched);
          } catch {
            setBids(list || []);
          } finally {
            setLoading(false);
          }
        });
      } catch {
        setLoading(false);
      }
    })();

    return () => unsub?.();
  }, [jobId, reloadJob, enrichBidsWithProviders]);

  /* ---------- actions ---------- */
  const confirmAndAccept = (bid) => {
    const price = DKK(bid?.price);
    Alert.alert(
      "Accepter bud?",
      `Du accepterer buddet på ${price}. Opgaven flyttes derefter til “I gang”.`,
      [
        { text: "Fortryd", style: "cancel" },
        { text: "Accepter", style: "default", onPress: () => onAccept(bid) },
      ]
    );
  };

  const confirmAndReject = (bid) => {
    Alert.alert("Afvis bud?", "Buddet bliver fjernet fra listen.", [
      { text: "Fortryd", style: "cancel" },
      { text: "Afvis", style: "destructive", onPress: () => onRejectBid(bid) },
    ]);
  };

  const confirmAndDeleteRequest = () => {
    Alert.alert("Slet opgave?", "Opgaven fjernes fra din oversigt.", [
      { text: "Fortryd", style: "cancel" },
      { text: "Slet", style: "destructive", onPress: onDeleteRequest },
    ]);
  };

  const onDeleteRequest = async () => {
    if (!jobId) return;

    const open = normalizeStatus(job?.status || "open") === "open";
    if (!open || isNowAssigned) {
      Alert.alert("Kan ikke slettes", "Opgaven er ikke længere åben, så den kan ikke slettes.");
      return;
    }

    try {
      setBusy(true);
      await softDeleteServiceRequest(jobId);
      Alert.alert("Slettet", "Opgaven er fjernet fra dine opgaver.");
      navigation.goBack();
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke slette opgaven.");
    } finally {
      setBusy(false);
    }
  };

  const onRejectBid = async (bid) => {
    if (!bid?.id) return;
    if (isNowAssigned) return;

    try {
      setBusy(true);
      setBusyBidId(bid.id);

      await rejectBid(bid.id);
      setBids((prev) => (prev || []).filter((x) => x.id !== bid.id));
      setSheetOpen(false);
      setSelectedBid(null);
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke afvise buddet.");
    } finally {
      setBusy(false);
      setBusyBidId(null);
    }
  };

  async function onAccept(bid) {
    if (!bid?.id || busy) return;

    const { data: uData } = await supabase.auth.getUser();
    if (!uData?.user?.id) {
      Alert.alert("Ikke logget ind", "Log ind for at acceptere bud.");
      return;
    }

    if (isNowAssigned) {
      Alert.alert("Allerede tildelt", "Opgaven har allerede et accepteret bud.");
      return;
    }
    if (normalizeStatus(job?.status || "open") !== "open") {
      Alert.alert("Lukket opgave", "Denne opgave kan ikke længere tildeles.");
      return;
    }

    try {
      setBusy(true);
      setBusyBidId(bid.id);

      await acceptBidSafe(jobId, bid.id);

      setNotice("✅ Bud accepteret! Opgaven er rykket til fanen “I gang” under Mine opgaver.");
      setTimeout(() => setNotice(""), 6000);

      setSheetOpen(false);
      setSelectedBid(null);

      // refresh job
      await reloadJob();
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke acceptere bud.");
    } finally {
      setBusy(false);
      setBusyBidId(null);
    }
  }

  const onRefresh = async () => {
    setRefreshing(true);
    await reloadJob();
    setTimeout(() => setRefreshing(false), 250);
  };

  /* ---------- UI ---------- */
  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter bud…</Text>
      </View>
    );
  }

  const st = statusDisplay(job?.status || (isNowAssigned ? "assigned" : "open"));
  const canDelete = !isNowAssigned && normalizeStatus(job?.status || "open") === "open";

  const openBidDetails = (bid) => {
    setSelectedBid(bid);
    setSheetOpen(true);
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setSelectedBid(null);
  };

  const Header = () => (
    <View>
      {/* Topbar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          activeOpacity={0.85}
        >
          <Ionicons name="chevron-back" size={18} color={styles._iconDark.color} />
        </TouchableOpacity>

        <Text style={styles.topBarTitle}>Bud på opgaven</Text>
        <View style={{ width: 40 }} />
      </View>

      <Text style={styles.title}>Bud på opgaven</Text>

      {!!notice && (
        <View style={styles.notice}>
          <Ionicons name="checkmark-circle-outline" size={18} color={styles._noticeIcon.color} />
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

      {/* Job hero */}
      {job ? (
        <View style={sx.jobCard}>
          {!!job.imageUrl && (
            <View style={sx.jobImageWrap}>
              <RequestImage
                value={job.imageUrl}
                imageStyle={sx.jobImage}
                placeholderStyle={sx.jobImagePlaceholder}
                placeholderText="HarborHub"
              />

              <View style={[sx.chip, sx[`chip_${st.styleKey}`] || sx.chip_unknown, sx.chipOnImage]}>
                <Text style={sx.chipText}>{st.label}</Text>
              </View>
            </View>
          )}

          <View style={sx.jobHeaderRow}>
            <Text style={sx.jobType} numberOfLines={1}>
              {serviceTitle(job)}
            </Text>

            {!job.imageUrl ? (
              <View style={[sx.chip, sx[`chip_${st.styleKey}`] || sx.chip_unknown]}>
                <Text style={sx.chipText}>{st.label}</Text>
              </View>
            ) : null}
          </View>

          {!!job.description && (
            <Text style={sx.jobDesc} numberOfLines={3}>
              {job.description}
            </Text>
          )}

          <View style={sx.metaGrid}>
            <View style={sx.metaItem}>
              <Text style={sx.metaLabel}>Budget</Text>
              <Text style={sx.metaValue}>{DKK(job.budget)}</Text>
            </View>

            <View style={sx.metaItem}>
              <Text style={sx.metaLabel}>Deadline</Text>
              <Text style={sx.metaValue}>{deadlineLabel(job)}</Text>
            </View>

            {!!job?.location?.label && (
              <View style={[sx.metaItem, { flexBasis: "100%" }]}>
                <Text style={sx.metaLabel}>Placering</Text>
                <Text style={sx.metaValue} numberOfLines={1}>
                  {job.location.label}
                </Text>
              </View>
            )}
          </View>
        </View>
      ) : null}

      {/* Delete request */}
      {canDelete ? (
        <TouchableOpacity
          style={[styles.btnDangerGhost, busy && styles.btnDisabled]}
          onPress={confirmAndDeleteRequest}
          disabled={busy}
          activeOpacity={0.9}
        >
          <Ionicons name="trash-outline" size={18} color={styles._dangerIcon.color} />
          <Text style={styles.btnDangerGhostText}>{busy ? "Sletter..." : "Slet opgave"}</Text>
        </TouchableOpacity>
      ) : null}

      {/* AI box */}
      {!isNowAssigned && visibleBids.length > 0 && recommendedId ? (
        <View style={sx.aiBox}>
          <View style={sx.aiHeader}>
            <Ionicons name="sparkles-outline" size={16} color={sx._aiIcon.color} />
            <Text style={sx.aiTitle}>AI anbefaler</Text>
          </View>
          <Text style={sx.aiText}>{ai.explanation}</Text>
        </View>
      ) : null}

      {/* Section header */}
      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>Bud ({visibleBids.length})</Text>

        {isNowAssigned ? (
          <View style={styles.smallPill}>
            <Ionicons name="lock-closed-outline" size={14} color={styles._pillIcon.color} />
            <Text style={styles.smallPillText}>Låst</Text>
          </View>
        ) : (
          <View style={styles.smallPill}>
            <Ionicons name="swap-vertical-outline" size={14} color={styles._pillIcon.color} />
            <Text style={styles.smallPillText}>Billigst først</Text>
          </View>
        )}
      </View>

      {visibleBids.length === 0 && (
        <View style={styles.emptyWrap}>
          <Ionicons name="pricetag-outline" size={28} color={styles._mutedIcon.color} />
          <Text style={styles.emptyTitle}>Ingen bud endnu</Text>
          <Text style={styles.emptySub}>Når en mekaniker byder, dukker det op her.</Text>
        </View>
      )}
    </View>
  );

  const renderBid = ({ item: b }) => {
    const isAccepted = !!b.accepted || (acceptedBidId && acceptedBidId === b.id);
    const isRecommended = recommendedId === b.id;

    const name = b?.provider?.name || "Ukendt mekaniker";
    const rating = b?.provider?.avgRating ?? 0;
    const reviewCount = b?.provider?.reviewCount ?? 0;

    const initials = initialsFromName(name);
    const disabled = busy || busyBidId === b.id;

    return (
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={() => openBidDetails(b)}
        style={[
          styles.bidCard,
          isAccepted && styles.bidCardAccepted,
          !isNowAssigned && isRecommended && styles.bidCardRecommended,
        ]}
      >
        {/* Header row */}
        <View style={styles.bidTopRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>

            <View style={styles.providerCol}>
            <Text style={styles.providerName} numberOfLines={1}>
              {name}
            </Text>

            <View style={styles.ratingRow}>
              <Stars rating={rating} />
              {!!reviewCount && (
                <Text style={styles.reviewCountText}>
                  {reviewCount} {reviewCount === 1 ? "anmeldelse" : "anmeldelser"}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.priceWrap}>
            <Text style={styles.bidPrice}>{DKK(Number(b.price))}</Text>

            <View style={styles.badgeRow}>
              {!isNowAssigned && isRecommended && !isAccepted ? (
                <View style={[styles.badge, styles.badgeRecommended]}>
                  <Ionicons name="sparkles" size={12} color={styles._badgeOnGreen.color} />
                  <Text style={styles.badgeTextOnGreen}>Anbefalet</Text>
                </View>
              ) : null}

              {isAccepted ? (
                <View style={[styles.badge, styles.badgeAccepted]}>
                  <Ionicons name="checkmark" size={12} color={styles._badgeOnGray.color} />
                  <Text style={styles.badgeTextOnGray}>Accepteret</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {/* Message */}
        {!!b.message && (
          <Text style={styles.bidMessage} numberOfLines={2}>
            {b.message}
          </Text>
        )}

        {/* Actions inline (kun når åben) */}
        {!isNowAssigned ? (
          <View style={{ marginTop: 12 }}>
            <TouchableOpacity
              style={[styles.btnPrimary, disabled && styles.btnDisabled]}
              onPress={() => confirmAndAccept(b)}
              disabled={disabled}
              activeOpacity={0.9}
            >
              <View style={styles.btnContent}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={styles._iconOnPrimary.color}
                />
                <Text style={styles.btnPrimaryText}>
                  {busyBidId === b.id ? "Arbejder…" : "Accepter bud"}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btnRejectGhost, disabled && styles.btnDisabled]}
              onPress={() => confirmAndReject(b)}
              disabled={disabled}
              activeOpacity={0.9}
            >
              <View style={styles.btnContent}>
                <Ionicons name="close-circle-outline" size={18} color={styles._dangerIcon.color} />
                <Text style={styles.btnRejectGhostText}>Afvis bud</Text>
              </View>
            </TouchableOpacity>
          </View>
        ) : isAccepted ? (
          <View style={styles.acceptedFooter}>
            <Ionicons name="checkmark-circle" size={18} color={styles._successIcon.color} />
            <Text style={styles.acceptedFooterText}>
              Buddet er accepteret – opgaven ligger nu under “I gang”.
            </Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const Sheet = () => {
    if (!selectedBid) return null;

    const b = selectedBid;
    const isAccepted = !!b.accepted || (acceptedBidId && acceptedBidId === b.id);
    const isRecommended = recommendedId === b.id;

    const name = b?.provider?.name || "Ukendt mekaniker";
    const rating = b?.provider?.avgRating ?? 0;
    const reviewCount = b?.provider?.reviewCount ?? 0;

    const disabled = busy || busyBidId === b.id;

    return (
      <Modal visible={sheetOpen} transparent animationType="fade" onRequestClose={closeSheet}>
        <Pressable style={styles.sheetOverlay} onPress={closeSheet} />

        <View style={styles.sheetWrap}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <View style={styles.sheetAvatar}>
                <Text style={styles.sheetAvatarText}>{initialsFromName(name)}</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle} numberOfLines={1}>
                  {name}
                </Text>

                <View style={styles.sheetSubRow}>
                  <Stars rating={rating} />
                  {!!reviewCount && (
  <Text style={styles.reviewCountText} numberOfLines={1}>
    {reviewCount} {reviewCount === 1 ? "anmeldelse" : "anmeldelser"}
  </Text>
)}

                </View>
              </View>

              <TouchableOpacity style={styles.sheetCloseBtn} onPress={closeSheet} activeOpacity={0.85}>
                <Ionicons name="close" size={18} color={styles._iconDark.color} />
              </TouchableOpacity>
            </View>

            <View style={styles.sheetPriceRow}>
              <Text style={styles.sheetPrice}>{DKK(Number(b.price))}</Text>

              <View style={styles.sheetBadges}>
                {!isNowAssigned && isRecommended && !isAccepted ? (
                  <View style={[styles.badge, styles.badgeRecommended]}>
                    <Ionicons name="sparkles" size={12} color={styles._badgeOnGreen.color} />
                    <Text style={styles.badgeTextOnGreen}>Anbefalet</Text>
                  </View>
                ) : null}

                {isAccepted ? (
                  <View style={[styles.badge, styles.badgeAccepted]}>
                    <Ionicons name="checkmark" size={12} color={styles._badgeOnGray.color} />
                    <Text style={styles.badgeTextOnGray}>Accepteret</Text>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={styles.sheetInfoGrid}>
              <View style={styles.sheetInfoItem}>
                <Text style={styles.sheetInfoLabel}>Sendt</Text>
                <Text style={styles.sheetInfoValue}>{fmtDate(b.created_at) || "—"}</Text>
              </View>

              <View style={styles.sheetInfoItem}>
                <Text style={styles.sheetInfoLabel}>Status</Text>
                <Text style={styles.sheetInfoValue}>
                  {isAccepted ? "Accepteret" : isNowAssigned ? "Låst" : "Aktivt"}
                </Text>
              </View>
            </View>

            {!!b.message ? (
              <View style={styles.sheetMessageBox}>
                <Text style={styles.sheetMessageTitle}>Besked</Text>
                <Text style={styles.sheetMessageText}>{b.message}</Text>
              </View>
            ) : (
              <View style={styles.sheetMessageBox}>
                <Text style={styles.sheetMessageTitle}>Besked</Text>
                <Text style={styles.sheetMessageEmpty}>Ingen besked</Text>
              </View>
            )}

            {!isNowAssigned ? (
              <View style={{ marginTop: 12 }}>
                <TouchableOpacity
                  style={[styles.btnPrimary, disabled && styles.btnDisabled]}
                  onPress={() => confirmAndAccept(b)}
                  disabled={disabled}
                  activeOpacity={0.9}
                >
                  <View style={styles.btnContent}>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={18}
                      color={styles._iconOnPrimary.color}
                    />
                    <Text style={styles.btnPrimaryText}>
                      {busyBidId === b.id ? "Arbejder…" : "Accepter bud"}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btnRejectGhost, disabled && styles.btnDisabled]}
                  onPress={() => confirmAndReject(b)}
                  disabled={disabled}
                  activeOpacity={0.9}
                >
                  <View style={styles.btnContent}>
                    <Ionicons name="close-circle-outline" size={18} color={styles._dangerIcon.color} />
                    <Text style={styles.btnRejectGhostText}>Afvis bud</Text>
                  </View>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.sheetClosePrimary} onPress={closeSheet} activeOpacity={0.9}>
                <View style={styles.btnContent}>
                  <Ionicons name="checkmark-outline" size={18} color={styles._iconOnPrimary.color} />
                  <Text style={styles.sheetClosePrimaryText}>Færdig</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <FlatList
        data={visibleBids}
        keyExtractor={(it) => String(it.id)}
        renderItem={renderBid}
        ListHeaderComponent={Header}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
      />

      <Sheet />
    </SafeAreaView>
  );
}
