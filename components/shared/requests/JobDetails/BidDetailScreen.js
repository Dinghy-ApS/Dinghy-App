import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "../../../../supabase";
import ProfileAvatar from "../ProfileAvatar";
import MechanicPortfolioSection from "./MechanicPortfolioSection";
import DinghyAlert from "../../../../services/DinghyAlert";
import {
  getProviderReviewFeed,
  listProviderPortfolioPreview,
} from "../../../../services/providersService";
import { notifyProvidersBidRejected } from "../../../../services/requestsService";
import s, { colors } from "../../../../styles/shared/requests/bidDetailStyles";
import ScreenLoader from "../../ScreenLoader";
import { normalizeTransportMode, ownerTransports } from "../../../../constants/transportModes";
import { FLOW_STEPS } from "../../../../constants/flowSteps";
import { captureBidAccepted } from "../../../../lib/analytics";

/* ---------- helpers ---------- */
const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";

const fmtDate = (iso) => {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    const date = d.toLocaleDateString("da-DK");
    const time = d.toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" });
    return `${date} kl. ${time}`;
  } catch {
    return "—";
  }
};

function pickAvatar(row) {
  const r = row && typeof row === "object" ? row : {};
  return (
    r.avatar_url ??
    r.avatarUrl ??
    r.avatar_path ??
    r.avatarPath ??
    r.avatar_key ??
    r.avatarKey ??
    r.profile_image ??
    r.profileImage ??
    r.profile_image_url ??
    r.profileImageUrl ??
    r.image_url ??
    r.imageUrl ??
    r.photo_url ??
    r.photoUrl ??
    r.picture_url ??
    r.pictureUrl ??
    r.picture ??
    r.photo ??
    r.image ??
    null
  );
}

function toNum(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function clampRating(value) {
  const n = toNum(value);
  if (n == null) return 0;
  if (n < 0) return 0;
  if (n > 5) return 5;
  return n;
}

function pickRatingCount(source) {
  const count =
    toNum(source?.rating_count) ??
    toNum(source?.review_count) ??
    toNum(source?.reviews_count) ??
    toNum(source?.ratingCount) ??
    toNum(source?.reviewCount) ??
    toNum(source?.total_reviews);

  if (count == null || count <= 0) return 0;
  return Math.round(count);
}

function pickRatingAverage(source) {
  const direct =
    toNum(source?.avg_rating) ??
    toNum(source?.avgRating) ??
    toNum(source?.average_rating) ??
    toNum(source?.rating_average) ??
    toNum(source?.rating_avg) ??
    toNum(source?.review_avg) ??
    toNum(source?.rating);

  if (direct != null && direct > 0) return clampRating(direct);

  const sum = toNum(source?.rating_sum) ?? toNum(source?.review_sum) ?? toNum(source?.reviews_rating_sum) ?? 0;
  const count = pickRatingCount(source);
  if (count <= 0) return 0;
  return clampRating(sum / count);
}

function bidStatusLabel(s) {
  const st = String(s || "active").toLowerCase();
  if (st === "accepted") return "Accepteret";
  if (st === "rejected") return "Afvist";
  if (st === "withdrawn") return "Tilbagetrukket";
  return "Aktiv";
}

function looksLikePostalToken(token) {
  return /^\d{4}$/.test(String(token || "").trim());
}

function normalizeAddressTokens(label) {
  return String(label || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function dedupeCaseInsensitive(tokens) {
  const out = [];
  const seen = new Set();
  for (const token of tokens) {
    const key = String(token || "").trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(String(token).trim());
  }
  return out;
}

function formatDetailAddress(label) {
  const tokensRaw = normalizeAddressTokens(label);
  if (!tokensRaw.length) return "";

  const tokens = dedupeCaseInsensitive(tokensRaw);
  const postalIdxCombined = tokens.findIndex((t) => /^\d{4}\s+.+/.test(t));
  const postalIdx =
    postalIdxCombined >= 0 ? postalIdxCombined : tokens.findIndex((t) => looksLikePostalToken(t));

  let streetLine = "";
  let cityLine = "";

  if (postalIdxCombined >= 0) {
    const combined = tokens[postalIdxCombined];
    const match = String(combined).match(/^(\d{4})\s+(.+)$/);
    if (match) cityLine = `${match[1]} ${match[2]}`.trim();
  } else if (postalIdx >= 0) {
    const post = tokens[postalIdx];
    const city = tokens[postalIdx + 1] ? String(tokens[postalIdx + 1]).trim() : "";
    cityLine = city ? `${post} ${city}` : post;
  }

  const beforePostal = postalIdx >= 0 ? tokens.slice(0, postalIdx) : tokens.slice(0, 2);
  const houseNoCandidate = beforePostal.length > 1 ? beforePostal[beforePostal.length - 1] : "";
  const streetCandidate = beforePostal.length > 1 ? beforePostal[beforePostal.length - 2] : beforePostal[0] || "";

  if (/^\d+[A-Za-z]?$/.test(String(houseNoCandidate).trim()) && streetCandidate) {
    streetLine = `${streetCandidate} ${houseNoCandidate}`.trim();
  } else {
    streetLine = String(beforePostal[0] || "").trim();
  }

  const compact = [streetLine, cityLine].filter(Boolean).join(", ");
  return compact || tokens.slice(0, 2).join(", ");
}

function bidDeliveryInfo(bid) {
  const lat = Number(bid?.delivery_location_lat ?? bid?.deliveryLocationLat ?? bid?.delivery_location?.lat);
  const lng = Number(bid?.delivery_location_lng ?? bid?.deliveryLocationLng ?? bid?.delivery_location?.lng);
  const rawLabel = String(
    bid?.delivery_location_label ?? bid?.deliveryLocationLabel ?? bid?.delivery_location?.label ?? ""
  ).trim();
  const compactLabel = formatDetailAddress(rawLabel);
  const distanceKm = Number(bid?.delivery_distance_km ?? bid?.deliveryDistanceKm);

  return {
    hasCoords: Number.isFinite(lat) && Number.isFinite(lng),
    label: compactLabel || rawLabel || "",
    distanceKm: Number.isFinite(distanceKm) ? distanceKm : null,
  };
}

/** ✅ Safeguards: accept kun hvis bid er ACTIVE */
async function seedAcceptedJobFlowState(jobId) {
  const seededAtIso = new Date().toISOString();

  const { error } = await supabase
    .from("service_requests")
    .update({
      flow_step: FLOW_STEPS.AWAITING_TIME,
      proposed_time: null,
      proposed_by: null,
      confirmed_time: null,
      time_confirmed_at: null,
      updated_at: seededAtIso,
    })
    .eq("id", jobId);

  if (error) throw error;
}

async function acceptBidSafe(jobId, bidId) {
  // Først: hent bid og check status (blokkerer også RPC hvis den er "for løs")
  const { data: bid, error: bErr } = await supabase
    .from("bids")
    .select("id,service_request_id,provider_id,price,status")
    .eq("id", bidId)
    .eq("service_request_id", jobId)
    .maybeSingle();

  if (bErr) throw bErr;
  if (!bid) throw new Error("Bud findes ikke.");

  const st = String(bid.status || "active").toLowerCase();
  if (st !== "active") {
    throw new Error(`Buddet er ikke aktivt (${bidStatusLabel(st)}).`);
  }

  // 1) RPC først (hvis den findes)
  const { data, error } = await supabase.rpc("accept_bid", { p_bid_id: bidId });
  if (!error) {
    await seedAcceptedJobFlowState(jobId);
    return data;
  }

  // 2) fallback (client-side)
  const providerId = bid.provider_id || null;
  const price = Number(bid.price);

  if (!providerId) throw new Error("Bud mangler provider_id.");
  if (!Number.isFinite(price) || price <= 0) throw new Error("Bud mangler gyldig pris.");

  const acceptedAtIso = new Date().toISOString();

  const { error: rErr } = await supabase
    .from("service_requests")
    .update({
      status: "assigned",
      provider_id: providerId,
      accepted_bid_id: bidId,
      accepted_provider_id: providerId,
      accepted_price: price,
      accepted_at: acceptedAtIso,
      flow_step: FLOW_STEPS.AWAITING_TIME,
      proposed_time: null,
      proposed_by: null,
      confirmed_time: null,
      time_confirmed_at: null,
      updated_at: acceptedAtIso,
    })
    .eq("id", jobId);

  if (rErr) throw rErr;

  // ✅ accept kun den valgte, men kun hvis den stadig er active
  const { data: accRows, error: accErr } = await supabase
    .from("bids")
    .update({ status: "accepted" })
    .eq("id", bidId)
    .eq("service_request_id", jobId)
    .eq("status", "active")
    .select("id");

  if (accErr) throw accErr;
  if (!accRows || !accRows.length) throw new Error("Buddet er ikke længere aktivt.");

  // ✅ afvis kun andre ACTIVE bud
  const { data: rejectedRows, error: rejectOthersErr } = await supabase
    .from("bids")
    .update({ status: "rejected" })
    .eq("service_request_id", jobId)
    .neq("id", bidId)
    .eq("status", "active")
    .select("id");

  if (rejectOthersErr) throw rejectOthersErr;

  if (Array.isArray(rejectedRows) && rejectedRows.length > 0) {
    await notifyProvidersBidRejected({
      bidIds: rejectedRows.map((row) => row.id),
      reason: "another_bid_accepted",
    });
  }

  return true;
}

/** ✅ Safeguards: reject kun hvis bid er ACTIVE */
async function rejectBidSafe(jobId, bidId) {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("bids")
    .update({ status: "rejected", updated_at: now })
    .eq("id", bidId)
    .eq("service_request_id", jobId)
    .eq("status", "active")
    .select("id,status")
    .limit(1);

  if (error) throw error;
  if (!data || !data.length) {
    throw new Error("Buddet er ikke længere aktivt og kan ikke afvises igen.");
  }

  await notifyProvidersBidRejected({
    bidIds: data.map((row) => row.id),
    reason: "owner_rejected",
  });

  return data[0];
}

export default function BidDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();

  const jobId = route?.params?.jobId;
  const bidId = route?.params?.bidId;

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [job, setJob] = useState(null);
  const [bid, setBid] = useState(null);
  const [provider, setProvider] = useState(null);
  const [portfolioItems, setPortfolioItems] = useState([]);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [providerReviews, setProviderReviews] = useState([]);
  const [providerReviewsLoading, setProviderReviewsLoading] = useState(false);

  const jobIsOpen = useMemo(
    () => String(job?.status || "open").toLowerCase() === "open",
    [job]
  );

  const bidStatus = useMemo(
    () => String(bid?.status || "active").toLowerCase(),
    [bid]
  );

  // ✅ Man kan KUN handle (accept/reject) hvis job er åbent OG buddet er aktivt
  const canAct = useMemo(
    () => jobIsOpen && bidStatus === "active",
    [jobIsOpen, bidStatus]
  );

  useEffect(() => {
    navigation?.setOptions?.({ headerShown: false });
  }, [navigation]);

  const load = useCallback(async () => {
    if (!jobId || !bidId) return;

    setLoading(true);
    try {
      const [{ data: jobRow, error: jErr }, { data: bidRow, error: bErr }] =
        await Promise.all([
          supabase
            .from("service_requests")
            .select(
              "id,status,accepted_bid_id,accepted_provider_id,accepted_price,accepted_at,transport_mode,owner_delivers_boat,owner_delivery_distance_km"
            )
            .eq("id", jobId)
            .maybeSingle(),
          supabase
            .from("bids")
            .select("*")
            .eq("id", bidId)
            .eq("service_request_id", jobId)
            .maybeSingle(),
        ]);

      if (jErr) throw jErr;
      if (bErr) throw bErr;

      setJob(jobRow || null);
      setBid(bidRow || null);

      const pid = bidRow?.provider_id ? String(bidRow.provider_id) : null;
      if (!pid) {
        setProvider(null);
        return;
      }

      // 1) prøv RPC summary (rating + navn)
      let summaryName = "Mekaniker";
      let avgRating = 0;
      let reviewCount = 0;
      let avatar = null;

      try {
        const { data: summary, error: sErr } = await supabase.rpc(
          "get_provider_public_summaries",
          { p_profile_ids: [pid] }
        );

        if (!sErr && Array.isArray(summary) && summary[0]) {
          const s0 = summary[0];
          summaryName = s0.company_name || s0.full_name || summaryName;
          avgRating = pickRatingAverage(s0);
          reviewCount = pickRatingCount(s0);
          avatar = pickAvatar(s0) || avatar;
        }
      } catch {
        // ignore
      }

      // 2) suppler fra providers + profiles (for avatar + evt navn)
      const [{ data: provRow }, { data: profRow }] = await Promise.all([
        supabase.from("providers").select("*").eq("profile_id", pid).maybeSingle(),
        supabase.from("profiles").select("*").eq("id", pid).maybeSingle(),
      ]);

      const provName = provRow?.company_name || null;
      const profName = profRow?.full_name || null;

      const fallbackAvg = pickRatingAverage(provRow || {});
      const fallbackCnt = pickRatingCount(provRow || {});
      const mergedAvg = avgRating || fallbackAvg || 0;

      if (!(mergedAvg > 0)) {
        try {
          const { data: ratingAgg, error: aggErr } = await supabase.rpc(
            "get_provider_rating_aggregates",
            { p_provider_ids: [pid] }
          );

          if (!aggErr && Array.isArray(ratingAgg) && ratingAgg[0]) {
            const a0 = ratingAgg[0];
            const aggAvg =
              toNum(a0?.avg_rating) ??
              toNum(a0?.average_rating) ??
              toNum(a0?.avgRating) ??
              toNum(a0?.rating_average);
            const aggCount = toNum(a0?.rating_count) ?? toNum(a0?.review_count) ?? toNum(a0?.reviewCount);

            if (aggAvg != null && aggAvg > 0) avgRating = clampRating(aggAvg);
            if (aggCount != null && aggCount > 0) reviewCount = Math.round(aggCount);
          }

          if (!(avgRating > 0)) {
            const { data: reviewRows, error: reviewErr } = await supabase
              .from("reviews")
              .select("rating")
              .eq("provider_id", pid);

            if (!reviewErr && Array.isArray(reviewRows) && reviewRows.length) {
              let sum = 0;
              let count = 0;
              for (const row of reviewRows) {
                const r = toNum(row?.rating);
                if (r == null || r <= 0) continue;
                sum += r;
                count += 1;
              }
              if (count > 0) {
                avgRating = clampRating(sum / count);
                reviewCount = count;
              }
            }
          }
        } catch {
          // ignore review fallback errors
        }
      }

      setProvider({
        id: pid,
        name: provName || summaryName || profName || "Mekaniker",
        avgRating: avgRating || fallbackAvg || 0,
        reviewCount: reviewCount || fallbackCnt || 0,
        avatar: avatar || pickAvatar(provRow) || pickAvatar(profRow) || null,
        chargesEnabled: provRow?.charges_enabled ?? false,
      });
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke hente buddet.", { type: "danger" });
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }, [jobId, bidId, navigation]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const providerId = provider?.id;
    if (!providerId) {
      setPortfolioItems([]);
      return;
    }

    let alive = true;
    (async () => {
      setPortfolioLoading(true);
      try {
        const items = await listProviderPortfolioPreview(providerId, 3);
        if (!alive) return;
        setPortfolioItems(Array.isArray(items) ? items : []);
      } catch {
        if (!alive) return;
        setPortfolioItems([]);
      } finally {
        if (alive) setPortfolioLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [provider?.id]);

  useEffect(() => {
    const providerId = provider?.id;
    if (!providerId) {
      setProviderReviews([]);
      setProviderReviewsLoading(false);
      return;
    }

    let alive = true;
    (async () => {
      setProviderReviewsLoading(true);
      try {
        const feed = await getProviderReviewFeed(providerId, { limit: 3 });
        if (!alive) return;

        setProviderReviews(Array.isArray(feed?.reviews) ? feed.reviews : []);
        setProvider((prev) =>
          prev && prev.id === providerId
            ? {
                ...prev,
                avgRating: Number(feed?.avgRating) || 0,
                reviewCount: Number(feed?.reviewCount) || 0,
              }
            : prev
        );
      } catch {
        if (!alive) return;
        setProviderReviews([]);
      } finally {
        if (alive) setProviderReviewsLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [provider?.id]);

  const onAccept = useCallback(() => {
    if (!jobId || !bidId || busy) return;

    if (!jobIsOpen) {
      return DinghyAlert.show("Låst", "Opgaven er ikke længere åben.", { type: "info" });
    }
    if (bidStatus !== "active") {
      return DinghyAlert.show("Kan ikke accepteres", `Buddet er ${bidStatusLabel(bidStatus)}.`, { type: "danger" });
    }

    const priceDetail =
      bid?.price_type === "hourly"
        ? `${DKK(bid?.hourly_rate)}/time × ${Number(bid?.estimated_hours)} timer`
        : "fast pris";
    DinghyAlert.confirm("Accepter bud?", `Du accepterer buddet på ${DKK(bid?.price)} (${priceDetail}).`, {
      confirmLabel: "Accepter",
      onConfirm: async () => {
        try {
          setBusy(true);
          await acceptBidSafe(jobId, bidId);
          const time_to_accept_hours = bid?.created_at
            ? (Date.now() - new Date(bid.created_at).getTime()) / 3_600_000
            : null;
          captureBidAccepted({ job_id: jobId, time_to_accept_hours });
          navigation.navigate("JobDetail", {
            jobId,
            viewAs: "owner",
            focus: "bids",
            flash: 'Bud accepteret. Opgaven er rykket til fanen "I gang".',
          });
        } catch (e) {
          DinghyAlert.show("Fejl", e?.message || "Kunne ikke acceptere buddet.", { type: "danger" });
        } finally {
          setBusy(false);
        }
      },
    });
  }, [jobId, bidId, busy, jobIsOpen, bidStatus, bid?.price, navigation]);

  const onReject = useCallback(() => {
    if (!jobId || !bidId || busy) return;

    if (!jobIsOpen) {
      return DinghyAlert.show("Låst", "Opgaven er ikke længere åben.", { type: "info" });
    }
    if (bidStatus !== "active") {
      return DinghyAlert.show("Kan ikke afvises", `Buddet er ${bidStatusLabel(bidStatus)}.`, { type: "danger" });
    }

    DinghyAlert.confirm("Afvis bud?", "Buddet bliver afvist.", {
      danger: true,
      confirmLabel: "Afvis",
      onConfirm: async () => {
        try {
          setBusy(true);
          await rejectBidSafe(jobId, bidId);
          navigation.navigate("JobDetail", {
            jobId,
            viewAs: "owner",
            focus: "bids",
            flash: "Bud afvist.",
          });
        } catch (e) {
          DinghyAlert.show("Fejl", e?.message || "Kunne ikke afvise buddet.", { type: "danger" });
        } finally {
          setBusy(false);
        }
      },
    });
  }, [jobId, bidId, busy, jobIsOpen, bidStatus, navigation]);

  if (loading) {
    return <ScreenLoader message="Henter bud…" />;
  }

  if (!bid) {
    return (
      <View style={s.center}>
        <Text style={s.centerText}>Bud findes ikke.</Text>
      </View>
    );
  }

  const name = provider?.name || "Ukendt mekaniker";
  const ratingTxt =
    provider?.avgRating && provider?.avgRating > 0 ? `★ ${provider.avgRating.toFixed(1)}` : "—";
  const reviewsTxt =
    provider?.reviewCount && provider?.reviewCount > 0
      ? `(${provider.reviewCount} anmeldelser)`
      : "";
  const delivery = bidDeliveryInfo(bid);
  const ownerDeliversBoat = ownerTransports(
    normalizeTransportMode(job?.transport_mode)
  ) || Boolean(job?.owner_delivers_boat ?? job?.ownerDeliversBoat);
  const isBidAccepted = !!(job?.accepted_provider_id && bid?.provider_id && job.accepted_provider_id === bid.provider_id);

  return (
    <View style={s.screen}>
      {/* SAFE TOPBAR */}
      <View style={[s.topBar, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          style={s.backBtn}
          onPress={() => navigation.goBack()}
          activeOpacity={0.88}
          hitSlop={{ top: 12, left: 12, right: 12, bottom: 12 }}
        >
          <Ionicons name="chevron-back" size={20} color={s._iconText.color} />
        </TouchableOpacity>

        <Text style={s.topTitle}>Bud detaljer</Text>
        <View style={{ width: 42 }} />
      </View>

      <ScrollView contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Provider card */}
        <View style={s.card}>
          <View style={s.row}>
            <ProfileAvatar
              value={provider?.avatar}
              name={name}
              containerStyle={s.avatar}
              imageStyle={s.avatarImg}
              textStyle={s.avatarText}
            />

            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <Text style={s.name} numberOfLines={1}>
                  {name}
                </Text>
                {provider?.chargesEnabled && (
                  <View style={{
                    backgroundColor: "#DCFCE7",
                    borderRadius: 8,
                    paddingHorizontal: 7,
                    paddingVertical: 3,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 3,
                  }}>
                    <Ionicons name="checkmark-circle" size={12} color="#16A34A" />
                    <Text style={{ fontSize: 11, fontWeight: "800", color: "#15803D" }}>
                      Verificeret
                    </Text>
                  </View>
                )}
              </View>
              <View style={s.ratingRow}>
                <Text style={s.ratingText}>{ratingTxt}</Text>
                {!!reviewsTxt && <Text style={s.ratingSub}>{reviewsTxt}</Text>}
              </View>
            </View>
          </View>

          <View style={s.priceBox}>
            <Text style={s.price}>{DKK(bid.price)}</Text>
            <Text style={s.priceSub}>Sendt: {fmtDate(bid.created_at)}</Text>
            <Text style={[s.priceSub, { marginTop: 6 }]}>
              Status: {bidStatusLabel(bidStatus)}
            </Text>

            {/* Prisspecifikation */}
            <View style={s.priceBreakdown}>
              {bid.price_type === "hourly" ? (
                <View style={s.priceBreakdownRow}>
                  <Text style={s.priceBreakdownLabel}>Timepris</Text>
                  <Text style={s.priceBreakdownValue}>
                    {DKK(bid.hourly_rate)}/time × {Number(bid.estimated_hours)} timer
                    {" = "}{DKK(Math.round(Number(bid.hourly_rate) * Number(bid.estimated_hours)))}
                  </Text>
                </View>
              ) : (
                <View style={s.priceBreakdownRow}>
                  <Text style={s.priceBreakdownLabel}>Fast pris</Text>
                  <Text style={s.priceBreakdownValue}>
                    {DKK(bid.price - (bid.transport_cost || 0) - (bid.materials_cost || 0))}
                  </Text>
                </View>
              )}
              {bid.transport_cost > 0 && !ownerDeliversBoat && (
                <View style={s.priceBreakdownRow}>
                  <Text style={s.priceBreakdownLabel}>Transport</Text>
                  <Text style={s.priceBreakdownValue}>+ {DKK(bid.transport_cost)}</Text>
                </View>
              )}
              {bid.materials_cost > 0 && (
                <View style={s.priceBreakdownRow}>
                  <Text style={s.priceBreakdownLabel}>Materialer</Text>
                  <Text style={s.priceBreakdownValue}>+ {DKK(bid.materials_cost)}</Text>
                </View>
              )}
              {(bid.transport_cost > 0 || bid.materials_cost > 0 || bid.price_type === "hourly") && (
                <View style={[s.priceBreakdownRow, s.priceBreakdownTotal]}>
                  <Text style={s.priceBreakdownTotalLabel}>Samlet</Text>
                  <Text style={s.priceBreakdownTotalValue}>{DKK(bid.price)}</Text>
                </View>
              )}
            </View>
          </View>

          <View style={s.messageBox}>
            <Text style={s.messageTitle}>Besked</Text>
            <Text style={s.messageText}>{bid.message ? bid.message : "Ingen besked"}</Text>
          </View>

          {ownerDeliversBoat && isBidAccepted && (delivery.label || delivery.hasCoords) ? (
            <View style={s.messageBox}>
              <Text style={s.messageTitle}>Afleveringslokation</Text>
              <Text style={s.messageText}>{delivery.label || "Lokation valgt i kort"}</Text>
              {Number.isFinite(delivery.distanceKm) ? (
                <Text style={s.messageMeta}>Afstand fra bådens lokation: {delivery.distanceKm.toFixed(1)} km</Text>
              ) : null}
            </View>
          ) : null}
        </View>

        {!jobIsOpen ? (
          <View style={s.locked}>
            <Ionicons name="lock-closed-outline" size={18} color={s._iconMuted.color} />
            <Text style={s.lockedText}>Opgaven er låst – bud kan ikke ændres.</Text>
          </View>
        ) : bidStatus !== "active" ? (
          <View style={s.locked}>
            <Ionicons name="information-circle-outline" size={18} color={s._iconMuted.color} />
            <Text style={s.lockedText}>
              Dette bud er {bidStatusLabel(bidStatus).toLowerCase()} og kan ikke accepteres/afvises igen.
            </Text>
          </View>
        ) : null}

        <MechanicPortfolioSection
          items={portfolioItems}
          loading={portfolioLoading}
          onSeeAll={() => {
            if (!provider?.id) return;
            navigation.navigate("MechanicPortfolioList", { providerId: provider.id });
          }}
        />

        <View style={s.sectionCard}>
          <View style={s.sectionHeader}>
            <View style={{ flex: 1 }}>
              <Text style={s.sectionTitle}>Anmeldelser</Text>
              <Text style={s.sectionSubtitle}>
                {provider?.reviewCount > 0
                  ? `★ ${Number(provider?.avgRating || 0).toFixed(1)} · ${provider.reviewCount} ${provider.reviewCount === 1 ? "anmeldelse" : "anmeldelser"}`
                  : "Ingen anmeldelser endnu"}
              </Text>
            </View>

            {provider?.id ? (
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate("ProviderReviews", {
                    providerId: provider.id,
                    providerName: provider.name,
                  })
                }
                activeOpacity={0.85}
              >
                <Text style={s.sectionLink}>Se alle</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {providerReviewsLoading ? (
            <View style={s.sectionLoading}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : providerReviews.length === 0 ? (
            <View style={s.reviewEmptyBox}>
              <Text style={s.reviewEmptyTitle}>Ingen anmeldelser endnu</Text>
              <Text style={s.reviewEmptyText}>
                De første anmeldelser dukker op her, når bådejere deler deres oplevelse.
              </Text>
            </View>
          ) : (
            providerReviews.map((review) => {
              const dateLabel = review?.createdAt
                ? new Date(review.createdAt).toLocaleDateString("da-DK")
                : null;

              return (
                <View key={String(review?.id)} style={s.reviewCard}>
                  <View style={s.reviewHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.reviewTitle} numberOfLines={1}>
                        {review?.serviceTitle || "Serviceopgave"}
                      </Text>
                      <Text style={s.reviewMeta}>
                        {dateLabel ? `${dateLabel} · ` : ""}Rating: {(Number(review?.rating) || 0).toFixed(1)}
                      </Text>
                    </View>
                    <Ionicons name="star" size={16} color="#F59E0B" />
                  </View>

                  {review?.comment ? (
                    <Text style={s.reviewText}>{review.comment}</Text>
                  ) : (
                    <Text style={s.reviewTextMuted}>Ingen kommentar.</Text>
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Sticky actions bottom */}
      {canAct ? (
        <View style={[s.bottomBar, { paddingBottom: Math.max(14, insets.bottom + 10) }]}>
          <TouchableOpacity
            style={[s.primaryBtn, busy && s.disabled]}
            onPress={onAccept}
            disabled={busy}
            activeOpacity={0.9}
          >
            <View style={s.btnRow}>
              <Ionicons name="checkmark-circle-outline" size={18} color={s._iconOnPrimary.color} />
              <Text style={s.primaryText}>{busy ? "Arbejder…" : "Accepter bud"}</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[s.dangerBtn, busy && s.disabled]}
            onPress={onReject}
            disabled={busy}
            activeOpacity={0.9}
          >
            <View style={s.btnRow}>
              <Ionicons name="close-circle-outline" size={18} color={s._iconDanger.color} />
              <Text style={s.dangerText}>Afvis bud</Text>
            </View>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}
