// components/shared/requests/JobDetails/JobDetailView.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  TextInput,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { Ionicons } from "@expo/vector-icons";
import RequestMediaCarousel from "../RequestMediaCarousel";
import ProfileAvatar from "../ProfileAvatar";
import FlowStatusCard from "../../FlowStatusCard";
import BidCommentThread from "../../BidCommentThread";
import styles from "../../../../styles/shared/requests/jobDetailStyles";
import ScreenLoader from "../../ScreenLoader";
import { getTransportModeDisplayLabel, getTransportModeIcon } from "../../../../constants/transportModes";

/* ---------- helpers ---------- */
const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";

function bidStatusLabel(s) {
  const st = String(s || "active").toLowerCase();
  if (st === "accepted") return "Accepteret";
  if (st === "rejected") return "Afvist";
  if (st === "withdrawn") return "Tilbagetrukket";
  return "Aktiv";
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
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    label: compactLabel || rawLabel || "",
    distanceKm: Number.isFinite(distanceKm) ? distanceKm : null,
  };
}

const DESCRIPTION_COLLAPSED_LINES = 5;
const BID_SORT_OPTIONS = [
  { key: "cheapest", label: "Billigst" },
  { key: "rated", label: "Bedst rated" },
  { key: "closest", label: "Tættest på" },
];

function formatDistanceLabel(distanceKm) {
  const n = Number(distanceKm);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1) return "<1 km væk";
  return `${n.toFixed(1)} km væk`;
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

function formatAreaAddress(label) {
  const tokens = dedupeCaseInsensitive(normalizeAddressTokens(label));
  if (!tokens.length) return "";

  const postalCombined = tokens.find((t) => /^\d{4}\s+.+/.test(t));
  if (postalCombined) return postalCombined;

  const postalIdx = tokens.findIndex((t) => looksLikePostalToken(t));
  if (postalIdx >= 0) {
    const post = tokens[postalIdx];
    const city = tokens[postalIdx + 1] ? String(tokens[postalIdx + 1]).trim() : "";
    return city ? `${post} ${city}` : post;
  }

  return String(tokens[tokens.length - 1] || "").trim();
}

function compactTypeLabel(value) {
  const raw = String(value || "").trim();
  if (!raw) return "—";

  const parts = raw
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  const unique = dedupeCaseInsensitive(parts);
  if (!unique.length) return raw;
  if (unique.length <= 2) return unique.join(" • ");

  return `${unique[0]} • ${unique[1]} +${unique.length - 2}`;
}

function formatKrOrDash(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "—";
  return DKK(amount);
}

function StarsInline({ rating }) {
  const r = Number(rating || 0);
  if (!r) return <Text style={styles.bidMuted}>—</Text>;
  const full = Math.floor(r);
  const half = r - full >= 0.5;

  return (
    <Text style={styles.bidStars}>
      {"★".repeat(full)}
      {half ? "½" : ""}{" "}
      <Text style={styles.bidStarsSub}>({r.toFixed(1)})</Text>
    </Text>
  );
}

function StatusPill({ status }) {
  const s = String(status || "").toLowerCase();

  let label = s.replaceAll("_", " ");
  let pillStyle = styles.pillDefault;
  let textStyle = styles.pillDefaultText;
  let dotStyle = styles.pillDotDefault;

  if (s === "open") {
    label = "Åben";
    pillStyle = styles.pillOpen;
    textStyle = styles.pillOpenText;
    dotStyle = styles.pillDotOpen;
  } else if (s === "assigned") {
    label = "Tildelt";
    pillStyle = styles.pillAssigned;
    textStyle = styles.pillAssignedText;
    dotStyle = styles.pillDotAssigned;
  } else if (s === "in_progress") {
    label = "I gang";
    pillStyle = styles.pillInProgress;
    textStyle = styles.pillInProgressText;
    dotStyle = styles.pillDotInProgress;
  } else if (s === "completed") {
    label = "Afsluttet";
    pillStyle = styles.pillCompleted;
    textStyle = styles.pillCompletedText;
    dotStyle = styles.pillDotCompleted;
  } else if (s === "paid") {
    label = "Betalt";
    pillStyle = styles.pillCompleted;        // genbrug eller lav nye styles hvis du vil
    textStyle = styles.pillCompletedText;
    dotStyle = styles.pillDotCompleted;
  } else if (s === "reviewed") {
    label = "Anmeldt";
    pillStyle = styles.pillDefault;          // lav evt. en lilla variant senere
    textStyle = styles.pillDefaultText;
    dotStyle = styles.pillDotDefault;
  } else if (s === "cancelled" || s === "canceled") {
    label = "Annulleret";
    pillStyle = styles.pillCancelled;
    textStyle = styles.pillCancelledText;
    dotStyle = styles.pillDotCancelled;
  }

  return (
    <View style={[styles.pill, pillStyle]}>
      <View style={[styles.pillDot, dotStyle]} />
      <Text style={[styles.pillText, textStyle]}>{label}</Text>
    </View>
  );
}

/* ── BidAddon: toggle + input for transport/materials ── */
function BidAddon({ label, icon, value, onChangeValue, saving, styles }) {
  const [open, setOpen] = useState(false);

  const toggle = () => {
    if (open) {
      onChangeValue("");
    }
    setOpen((v) => !v);
  };

  return (
    <View style={styles.bidAddonWrap}>
      <TouchableOpacity
        style={styles.bidAddonToggle}
        onPress={toggle}
        disabled={saving}
        activeOpacity={0.85}
      >
        <View style={[styles.bidAddonCheck, open && styles.bidAddonCheckActive]}>
          {open && <Ionicons name="checkmark" size={12} color="#fff" />}
        </View>
        <Ionicons name={icon} size={15} color={open ? styles._iconPrimary.color : styles._iconMuted.color} />
        <Text style={[styles.bidAddonLabel, open && styles.bidAddonLabelActive]}>{label}</Text>
      </TouchableOpacity>
      {open && (
        <TextInput
          style={styles.bidAddonInput}
          placeholder={`${label} (DKK)`}
          keyboardType="numeric"
          value={value}
          onChangeText={onChangeValue}
          editable={!saving}
          returnKeyType="next"
        />
      )}
    </View>
  );
}

/* ── BidTotalRow: live samlet bud ────────────────────── */
function BidTotalRow({ priceType, fixedPrice, hourlyRate, estimatedHours, transportCost, materialsCost, styles }) {
  const transport = Math.max(0, Number(transportCost || 0) || 0);
  const materials = Math.max(0, Number(materialsCost || 0) || 0);

  let base = null;
  if (priceType === "hourly") {
    const r = Number(hourlyRate || 0);
    const h = Number(estimatedHours || 0);
    if (r > 0 && h > 0) base = Math.round(r * h);
  } else {
    const fp = Number(fixedPrice || 0);
    if (fp > 0) base = Math.round(fp);
  }

  if (base === null && transport === 0 && materials === 0) return null;

  const total = (base ?? 0) + transport + materials;

  return (
    <View style={styles.bidTotalRow}>
      <View style={styles.bidTotalDivider} />
      {base !== null && (transport > 0 || materials > 0) && (
        <View style={styles.bidTotalLineRow}>
          <Text style={styles.bidTotalLineLabel}>
            {priceType === "hourly" ? "Arbejde (estimat)" : "Fast pris"}
          </Text>
          <Text style={styles.bidTotalLineValue}>{DKK(base)}</Text>
        </View>
      )}
      {transport > 0 && (
        <View style={styles.bidTotalLineRow}>
          <Text style={styles.bidTotalLineLabel}>Transport</Text>
          <Text style={styles.bidTotalLineValue}>{DKK(transport)}</Text>
        </View>
      )}
      {materials > 0 && (
        <View style={styles.bidTotalLineRow}>
          <Text style={styles.bidTotalLineLabel}>Materialer</Text>
          <Text style={styles.bidTotalLineValue}>{DKK(materials)}</Text>
        </View>
      )}
      <View style={styles.bidTotalSumRow}>
        <Text style={styles.bidTotalSumLabel}>Samlet bud</Text>
        <Text style={styles.bidTotalSumValue}>{DKK(total)}</Text>
      </View>
    </View>
  );
}

export default function JobDetailView({
  loading,
  job,
  boat,
  title,
  createdLabel,
  locationLabel,
  priceLabel,
  role,
  ownerDeliversBoat,
  ownerDeliveryDistanceKm,
  bidDeliveryLocation,
  bidDeliveryAddress,
  bidDeliverySuggestions,
  bidDeliverySuggestLoading,
  bidDeliverySuggestError,
  resolvingBidDeliveryAddress,
  P,
  saving,
  priceType,
  fixedPrice,
  hourlyRate,
  estimatedHours,
  transportCost,
  materialsCost,
  message,
  descExpanded,
  scrollRef,
  priceRef,
  setPriceType,
  setFixedPrice,
  setHourlyRate,
  setEstimatedHours,
  setTransportCost,
  setMaterialsCost,
  setMessage,
  toggleDesc,
  onBack,
  onOpenMedia,
  onOpenStatus,
  openRoute,
  openChat,
  onOpenBoat,
  onCancelProvider,
  onCancelOwner,
  onDeleteRequest,
  onPrimaryPress,
  primaryCta,
  myBid,
  deadlineLabel,

  bids,
  bidSortMode,
  onChangeBidSort,
  onPressBid,
  registerScrollToBids,
  autoFocusSection,
  flash,

  canDeleteIcon,
  canCancelRequest,
  cancelActionLabel,

  // ✅ NYT (edit)
  canEditIcon,
  onEditRequest,

  // ✅ NYT (withdraw)
  canWithdrawMyBid,
  onWithdrawMyBid,
  onChangeBidDeliveryAddress,
  onSelectBidDeliverySuggestion,
  onUseBidDeliveryAddress,
  onOpenBidDeliveryMap,

  // ✅ Flow status
  flowStep,
  transportMode,
  isOwner,
  onFlowStepUpdate,
  proposedTime,
  proposedBy,
  confirmedTime,
  deadlineAt,
  onProposeTime,
  onConfirmTime,
  onReproposeTime,
  myBidData,
  onPayNow,
  acceptedPrice,
}) {
  const bidsYRef = useRef(0);
  const bidSectionYRef = useRef(0);
  const bidPriceInputYRef = useRef(0);
  const bidMessageInputYRef = useRef(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [focusedBidInput, setFocusedBidInput] = useState(null);
  const [expandedCommentBidId, setExpandedCommentBidId] = useState(null);

  const bidList = useMemo(() => (Array.isArray(bids) ? bids : []), [bids]);
  const hasBids = bidList.length > 0;
  const [descriptionLineCount, setDescriptionLineCount] = useState(0);

  const canSeeBids = useMemo(() => {
    return Boolean(P?.canChooseBid || P?.canViewBids || (hasBids && !P?.canBid));
  }, [P, hasBids]);

  const sortedBids = useMemo(() => {
    const arr = [...bidList];

    const rankStatus = (s) => {
      const st = String(s || "active").toLowerCase();
      if (st === "accepted") return 0;
      if (st === "active") return 1;
      if (st === "rejected") return 2;
      return 3; // withdrawn/andet
    };

    arr.sort((a, b) => {
      const sa = rankStatus(a?.status);
      const sb = rankStatus(b?.status);
      if (sa !== sb) return sa - sb;

      if (sa !== 1) {
        const ap = Number.isFinite(Number(a?.price)) ? Number(a.price) : Number.POSITIVE_INFINITY;
        const bp = Number.isFinite(Number(b?.price)) ? Number(b.price) : Number.POSITIVE_INFINITY;
        return ap - bp;
      }

      const aPrice = Number.isFinite(Number(a?.price)) ? Number(a.price) : Number.POSITIVE_INFINITY;
      const bPrice = Number.isFinite(Number(b?.price)) ? Number(b.price) : Number.POSITIVE_INFINITY;
      const aRatingRaw = Number(a?.provider_rating_value ?? a?.provider?.avgRating ?? a?.avg_rating);
      const bRatingRaw = Number(b?.provider_rating_value ?? b?.provider?.avgRating ?? b?.avg_rating);
      const aRating = Number.isFinite(aRatingRaw) && aRatingRaw > 0 ? aRatingRaw : null;
      const bRating = Number.isFinite(bRatingRaw) && bRatingRaw > 0 ? bRatingRaw : null;
      const aReviewsRaw = Number(
        a?.provider_review_count_value ?? a?.provider?.reviewCount ?? a?.rating_count
      );
      const bReviewsRaw = Number(
        b?.provider_review_count_value ?? b?.provider?.reviewCount ?? b?.rating_count
      );
      const aReviews = Number.isFinite(aReviewsRaw) && aReviewsRaw > 0 ? aReviewsRaw : 0;
      const bReviews = Number.isFinite(bReviewsRaw) && bReviewsRaw > 0 ? bReviewsRaw : 0;
      const aDistanceRaw = Number(a?.distance_km_from_job);
      const bDistanceRaw = Number(b?.distance_km_from_job);
      const aDistance =
        Number.isFinite(aDistanceRaw) && aDistanceRaw > 0 ? aDistanceRaw : Number.POSITIVE_INFINITY;
      const bDistance =
        Number.isFinite(bDistanceRaw) && bDistanceRaw > 0 ? bDistanceRaw : Number.POSITIVE_INFINITY;

      if (bidSortMode === "rated") {
        if ((bRating ?? -1) !== (aRating ?? -1)) return (bRating ?? -1) - (aRating ?? -1);
        if (bReviews !== aReviews) return bReviews - aReviews;
        if (aPrice !== bPrice) return aPrice - bPrice;
        return aDistance - bDistance;
      }

      if (bidSortMode === "closest") {
        if (aDistance !== bDistance) return aDistance - bDistance;
        if ((bRating ?? -1) !== (aRating ?? -1)) return (bRating ?? -1) - (aRating ?? -1);
        return aPrice - bPrice;
      }

      if (aPrice !== bPrice) return aPrice - bPrice;
      if ((bRating ?? -1) !== (aRating ?? -1)) return (bRating ?? -1) - (aRating ?? -1);
      return aDistance - bDistance;
    });

    return arr;
  }, [bidList, bidSortMode]);

  const descriptionText = useMemo(() => {
    const raw = job?.description ?? job?.payload?.description ?? "";
    return String(raw || "").trim();
  }, [job?.description, job?.payload?.description]);

  const selectedServicesText = useMemo(() => {
    const namesFromObjects = Array.isArray(job?.payload?.services)
      ? job.payload.services
          .map((s) => String(s?.name || "").trim())
          .filter(Boolean)
      : [];

    const namesFromArray = Array.isArray(job?.payload?.service_names)
      ? job.payload.service_names
          .map((s) => String(s || "").trim())
          .filter(Boolean)
      : [];

    const fromServiceName = String(job?.service_name || "").trim();

    const merged = [...namesFromObjects, ...namesFromArray];
    if (fromServiceName) {
      const split = fromServiceName
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      merged.push(...split);
    }

    const unique = [];
    const seen = new Set();
    for (const n of merged) {
      const k = n.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      unique.push(n);
    }

    return unique.join(", ");
  }, [job?.payload?.services, job?.payload?.service_names, job?.service_name]);

  const descriptionCombinedText = useMemo(() => {
    const parts = [];
    if (selectedServicesText) parts.push(`Valgte opgaver: ${selectedServicesText}`);
    if (descriptionText) parts.push(descriptionText);
    return parts.join("\n\n").trim();
  }, [selectedServicesText, descriptionText]);

  const isProviderView = role === "provider";
  const hideLocationSectionForTransport = Boolean(isProviderView && ownerDeliversBoat);
  const selectedBidDeliveryLabel = formatDetailAddress(String(bidDeliveryLocation?.label || "").trim());
  const hasSelectedBidDeliveryLocation =
    Number.isFinite(Number(bidDeliveryLocation?.lat)) && Number.isFinite(Number(bidDeliveryLocation?.lng));
  const selectedBidDeliverySummary = selectedBidDeliveryLabel || (hasSelectedBidDeliveryLocation ? "Lokation valgt på kort" : "");
  const compactLocationLabel = useMemo(
    () => formatDetailAddress(job?.locationParsed?.label || locationLabel || ""),
    [job?.locationParsed?.label, locationLabel]
  );
  const coarseLocationLabel = useMemo(
    () => formatAreaAddress(job?.locationParsed?.label || locationLabel || ""),
    [job?.locationParsed?.label, locationLabel]
  );
  const compactTypeLabelValue = useMemo(
    () => compactTypeLabel(selectedServicesText || job?.service_name || ""),
    [selectedServicesText, job?.service_name]
  );
  const winterStorage = useMemo(() => job?.winterStorage || null, [job?.winterStorage]);
  const winterStorageAddOnsText = useMemo(() => {
    const items = Array.isArray(winterStorage?.services?.addOns) ? winterStorage.services.addOns : [];
    if (!items.length) return "";
    return items
      .map((item) => String(item?.label || item?.key || "").trim())
      .filter(Boolean)
      .join(", ");
  }, [winterStorage?.services?.addOns]);
  const canToggleDescription = descriptionLineCount > DESCRIPTION_COLLAPSED_LINES;
  const shouldLimitHistoricDetails = ["completed", "paid", "reviewed"].includes(
    String(P?.status || "").toLowerCase()
  );
  const shouldMaskBidderIdentity = Boolean(isOwner && shouldLimitHistoricDetails);
  const canOpenBidDetails = Boolean(onPressBid && !shouldMaskBidderIdentity);

  useEffect(() => {
    setDescriptionLineCount(0);
  }, [descriptionCombinedText]);

  useEffect(() => {
    registerScrollToBids?.(() => {
      const y = Math.max(0, bidsYRef.current - 14);
      scrollRef?.current?.scrollTo({ y, animated: true });
    });
  }, [registerScrollToBids, scrollRef]);

  useEffect(() => {
    if (autoFocusSection !== "bids") return;
    requestAnimationFrame(() => {
      const y = Math.max(0, bidsYRef.current - 14);
      scrollRef?.current?.scrollTo({ y, animated: true });
    });
  }, [autoFocusSection, scrollRef]);

  const scrollBidSectionIntoView = useCallback((mode = "section") => {
    let targetY = bidSectionYRef.current - 14;
    if (mode === "price") {
      targetY = bidSectionYRef.current + bidPriceInputYRef.current - 24;
    } else if (mode === "message") {
      targetY = bidSectionYRef.current + bidMessageInputYRef.current - 34;
    }
    targetY = Math.max(0, targetY);

    requestAnimationFrame(() => {
      scrollRef?.current?.scrollTo?.({ y: targetY, animated: true });
    });
  }, [scrollRef]);

  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvt, () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener(hideEvt, () => {
      setKeyboardOpen(false);
      setFocusedBidInput(null);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!keyboardOpen || !focusedBidInput) return;
    const t = setTimeout(() => {
      scrollBidSectionIntoView(focusedBidInput);
    }, Platform.OS === "ios" ? 40 : 90);
    return () => clearTimeout(t);
  }, [keyboardOpen, focusedBidInput, scrollBidSectionIntoView]);

  if (loading) {
    return <ScreenLoader message="Henter opgave…" />;
  }

  if (!job) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundTitle}>Ikke fundet</Text>
        <Text style={styles.notFoundText}>Prøv at gå tilbage.</Text>
        <TouchableOpacity onPress={onBack} style={[styles.ctaBtn, styles.mt14]}>
          <Text style={styles.ctaBtnText}>Tilbage</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const bidCommentToggleStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginTop: -2,
  };
  const bidCommentToggleLabelStyle = {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: "#6B7280",
  };
  const bidCommentToggleLabelActiveStyle = { color: "#0a84ff" };
  const bidCommentThreadWrapStyle = {
    borderWidth: 1,
    borderColor: "#e6eef4",
    borderRadius: 16,
    backgroundColor: "#F8FBFF",
    padding: 12,
    marginTop: 2,
    marginBottom: 6,
  };

  const renderBidCard = (b) => {
    const id = String(b?.id || "");
    const status = String(b?.status || "active").toLowerCase();
    const isAccepted = status === "accepted";
    const isRejected = status === "rejected";
    const commentCount = Number(b?.comment_count ?? 0);
    const isCommentExpanded = expandedCommentBidId === id;
    const bidDistanceLabel = formatDistanceLabel(b?.distance_km_from_job);
    const hasBidDistance = !!bidDistanceLabel;

    const rawProviderName =
      b?.provider?.name ||
      b?.provider_name ||
      b?.company_name ||
      b?.full_name ||
      "Mekaniker";
    const providerName = shouldMaskBidderIdentity
      ? isAccepted
        ? "Accepteret mekaniker"
        : "Mekaniker"
      : rawProviderName;

    const avatar = shouldMaskBidderIdentity ? null : b?.provider?.avatar || null;
    const rating = Number(b?.provider_rating_value ?? b?.provider?.avgRating ?? b?.avg_rating ?? 0);
    const reviewCount = Number(
      b?.provider_review_count_value ?? b?.provider?.reviewCount ?? b?.rating_count ?? 0
    );

    const bidPrice = DKK(b?.price);
    const delivery = bidDeliveryInfo(b);

    return (
      <View key={id}>
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => onPressBid?.(b)}
          disabled={!canOpenBidDetails || saving}
          style={[
            styles.bidCard,
            isAccepted && styles.bidCardAccepted,
            isRejected && styles.bidCardRejected,
          ]}
        >
          <View style={styles.bidTopRow}>
            <ProfileAvatar
              value={avatar}
              name={providerName}
              containerStyle={styles.bidAvatar}
              imageStyle={styles.bidAvatarImage}
              textStyle={styles.bidAvatarText}
            />

            <View style={styles.bidMain}>
              <Text style={styles.bidName} numberOfLines={1}>
                {providerName}
              </Text>
              <View style={styles.bidMetaRow}>
                {shouldMaskBidderIdentity ? (
                  <Text style={styles.bidMuted}>Modpartsoplysninger skjult</Text>
                ) : (
                  <>
                    <View style={styles.bidRatingRow}>
                      <StarsInline rating={rating} />
                      {!!reviewCount ? (
                        <Text style={styles.bidReviews} numberOfLines={1}>
                          {reviewCount} {reviewCount === 1 ? "anmeldelse" : "anmeldelser"}
                        </Text>
                      ) : null}
                    </View>
                    {hasBidDistance ? (
                      <Text style={styles.bidDistanceMeta} numberOfLines={1}>
                        {bidDistanceLabel}
                      </Text>
                    ) : null}
                  </>
                )}
              </View>
            </View>

            <View style={styles.bidRight}>
              <Text
                style={[
                  styles.bidPrice,
                  isAccepted && styles.bidPriceAccepted,
                  isRejected && styles.bidPriceRejected,
                ]}
              >
                {bidPrice}
              </Text>
            </View>
          </View>

          <View style={styles.bidBadgesRow}>
            <View
              style={[
                styles.bidBadge,
                isAccepted
                  ? styles.bidBadgeAccepted
                  : isRejected
                  ? styles.bidBadgeRejected
                  : styles.bidBadgeActive,
              ]}
            >
              <Text
                style={[
                  styles.bidBadgeText,
                  isAccepted
                    ? styles.bidBadgeTextAccepted
                    : isRejected
                    ? styles.bidBadgeTextRejected
                    : styles.bidBadgeTextActive,
                ]}
              >
                {bidStatusLabel(status)}
              </Text>
            </View>
          </View>

          {!!b?.message && !shouldMaskBidderIdentity ? (
            <View style={styles.bidMessageBox}>
              <Text style={styles.bidMessage} numberOfLines={2}>
                {b.message}
              </Text>
            </View>
          ) : null}

          {ownerDeliversBoat && isAccepted && (delivery.label || delivery.hasCoords) ? (
            <View style={[styles.bidMessageBox, styles.bidDeliveryBox]}>
              <View style={styles.bidDeliveryHeader}>
                <Ionicons name="location-outline" size={14} color={styles._iconPrimary.color} />
                <Text style={styles.bidDeliveryTitle}>Afleveringssted</Text>
                {!shouldMaskBidderIdentity && Number.isFinite(delivery.distanceKm) ? (
                  <Text style={styles.bidDeliveryDistance}>{delivery.distanceKm.toFixed(1)} km</Text>
                ) : null}
              </View>
              <Text style={styles.bidMessage} numberOfLines={2}>
                {shouldMaskBidderIdentity
                  ? "Lokation skjules på afsluttede opgaver."
                  : delivery.label || "Lokation valgt i kort"}
              </Text>
            </View>
          ) : null}
        </TouchableOpacity>

        {/* Comment toggle */}
        {!isRejected && !shouldMaskBidderIdentity && (
          <TouchableOpacity
            style={bidCommentToggleStyle}
            onPress={() => setExpandedCommentBidId(isCommentExpanded ? null : id)}
            activeOpacity={0.8}
          >
            <Ionicons
              name={isCommentExpanded ? "chatbubble" : "chatbubble-outline"}
              size={13}
              color={commentCount > 0 ? "#0a84ff" : "#6B7280"}
            />
            <Text style={[bidCommentToggleLabelStyle, commentCount > 0 && bidCommentToggleLabelActiveStyle]}>
              {commentCount > 0
                ? `${commentCount} ${commentCount === 1 ? "spørgsmål" : "spørgsmål"}`
                : isOwner
                ? "Skriv til mekaniker"
                : "Se samtale"}
            </Text>
            <Ionicons
              name={isCommentExpanded ? "chevron-up" : "chevron-down"}
              size={12}
              color="#6B7280"
            />
          </TouchableOpacity>
        )}

        {/* Comment thread — shown when expanded */}
        {isCommentExpanded && (
          <View style={bidCommentThreadWrapStyle}>
            <BidCommentThread
              bidId={id}
              requestId={job?.id}
              bidMessage={b?.message || ""}
              providerName={providerName}
              providerAvatar={avatar}
              isOwner={isOwner}
              isAccepted={isAccepted}
            />
          </View>
        )}
      </View>
    );
  };

  const cancelHandler = onCancelOwner || onCancelProvider || null;
  const showTopChat = Boolean(P?.canOpenChat && openChat);
  const showTopStatus = Boolean(P?.canOpenStatus && onOpenStatus);
  const showTopCancel = Boolean(canCancelRequest && cancelHandler);

  // ✅ NYT: edit-ikon kun når allowed + handler findes
  const showTopEdit = Boolean(canEditIcon && onEditRequest);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
    >
      <StatusBar translucent barStyle="dark-content" backgroundColor="transparent" />

      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={[styles.scrollContent, keyboardOpen ? { paddingBottom: 24 } : null]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      >
        {/* COVER */}
        <View style={styles.coverWrap}>
          <RequestMediaCarousel
            media={job?.media}
            imageStyle={styles.coverImage}
            placeholderStyle={styles.coverPlaceholder}
            hideWhenEmpty={false}
            placeholderText="Dinghy"
            onPressMedia={onOpenMedia}
          />

          <View style={styles.topActions}>
            <TouchableOpacity onPress={onBack} style={styles.circleBtn} activeOpacity={0.9}>
              <Ionicons name="arrow-back" size={18} color={styles._iconText.color} />
            </TouchableOpacity>

            <View style={styles.topRightActions}>
              {showTopStatus ? (
                <TouchableOpacity
                  onPress={onOpenStatus}
                  style={[styles.circleBtn, styles.circleBtnPrimary]}
                  activeOpacity={0.9}
                  disabled={saving}
                >
                  <Ionicons name="time-outline" size={18} color={styles._iconPrimary.color} />
                </TouchableOpacity>
              ) : null}

              {showTopChat ? (
                <TouchableOpacity
                  onPress={openChat}
                  style={[styles.circleBtn, styles.circleBtnPrimary]}
                  activeOpacity={0.9}
                  disabled={saving}
                >
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={18}
                    color={styles._iconPrimary.color}
                  />
                </TouchableOpacity>
              ) : null}

              {/* ✅ NYT: Redigér */}
              {showTopEdit ? (
                <TouchableOpacity
                  onPress={onEditRequest}
                  style={styles.circleBtn}
                  activeOpacity={0.9}
                  disabled={saving}
                >
                  <Ionicons name="create-outline" size={18} color={styles._iconText.color} />
                </TouchableOpacity>
              ) : null}

              {showTopCancel ? (
                <TouchableOpacity
                  onPress={cancelHandler}
                  style={[styles.circleBtn, styles.circleBtnDanger]}
                  activeOpacity={0.9}
                  disabled={saving}
                >
                  <Ionicons
                    name="close-circle-outline"
                    size={18}
                    color={styles._iconDanger.color}
                  />
                </TouchableOpacity>
              ) : null}

              {canDeleteIcon ? (
                <TouchableOpacity
                  onPress={onDeleteRequest}
                  style={styles.circleBtn}
                  activeOpacity={0.9}
                  disabled={saving}
                >
                  <Ionicons name="trash-outline" size={18} color={styles._iconDanger.color} />
                </TouchableOpacity>
              ) : null}

            </View>
          </View>
        </View>

        {/* SHEET */}
        <View style={styles.sheet}>
          {!!flash && (
            <View style={styles.flash}>
              <View style={styles.flashIconWrap}>
                <Ionicons name="checkmark-circle" size={20} color="#16A34A" />
              </View>
              <Text style={styles.flashText}>{flash}</Text>
            </View>
          )}

          {(P?.status === "assigned" || P?.status === "in_progress" ||
            (isOwner && flowStep === "awaiting_payment")) && (
            <FlowStatusCard
              requestId={job?.id}
              transportMode={transportMode}
              flowStep={flowStep || "awaiting_time"}
              isOwner={isOwner}
              onStepComplete={onFlowStepUpdate}
              proposedTime={proposedTime}
              proposedBy={proposedBy}
              confirmedTime={confirmedTime}
              deadlineAt={deadlineAt}
              onPropose={onProposeTime}
              onConfirm={onConfirmTime}
              onRepropose={onReproposeTime}
              actionsDisabled={saving}
              onPayNow={onPayNow}
              acceptedPrice={acceptedPrice}
            />
          )}

          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeaderLeft}>
              <Text style={styles.title} numberOfLines={2}>
                {title}
              </Text>
              {!!createdLabel && <Text style={styles.created}>Oprettet {createdLabel}</Text>}
            </View>

            <StatusPill status={P?.status || job.status} />
          </View>

          {/* Facts */}
          <View style={styles.factsRow}>
            {priceLabel && priceLabel !== "—" && (
              <>
                <View style={styles.fact}>
                  <View style={styles.factIconWrap}>
                    <Ionicons name="cash-outline" size={18} color={styles._iconPrimary.color} />
                  </View>
                  <Text style={styles.factLabel}>Aftalt pris</Text>
                  <Text style={[styles.factValue, styles.factValueMulti]}>{priceLabel}</Text>
                </View>
                <View style={styles.factDivider} />
              </>
            )}

            <View style={styles.fact}>
              <View style={styles.factIconWrap}>
                <Ionicons name="calendar-outline" size={18} color={styles._iconPrimary.color} />
              </View>
              <Text style={styles.factLabel}>Deadline</Text>
              <Text style={[styles.factValue, styles.factValueMulti]} numberOfLines={2}>
                {deadlineLabel || "—"}
              </Text>
            </View>

            <View style={styles.factDivider} />

            <View style={styles.fact}>
              <View style={styles.factIconWrap}>
                <Ionicons name="construct-outline" size={18} color={styles._iconPrimary.color} />
              </View>
              <Text style={styles.factLabel}>Type af opgave</Text>
              <Text style={[styles.factValue, styles.factValueMulti]} numberOfLines={2}>
                {compactTypeLabelValue}
              </Text>
            </View>
          </View>

          {!!descriptionCombinedText && (
            <>
              <View style={styles.divider} />
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="document-text-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Beskrivelse</Text>
                </View>

                <View pointerEvents="none" style={styles.descriptionMeasureWrap}>
                  <Text
                    style={styles.sectionText}
                    onTextLayout={(e) => {
                      const count = Array.isArray(e?.nativeEvent?.lines) ? e.nativeEvent.lines.length : 0;
                      if (count !== descriptionLineCount) setDescriptionLineCount(count);
                    }}
                  >
                    {descriptionCombinedText}
                  </Text>
                </View>

                <Text
                  style={styles.sectionText}
                  numberOfLines={descExpanded ? 0 : DESCRIPTION_COLLAPSED_LINES}
                >
                  {descriptionCombinedText}
                </Text>

                {canToggleDescription ? (
                  <TouchableOpacity onPress={toggleDesc} activeOpacity={0.85} style={styles.linkBtn}>
                    <Text style={styles.linkBtnText}>{descExpanded ? "Vis mindre" : "Vis mere"}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </>
          )}

          {!!winterStorage && (
            <>
              <View style={styles.divider} />
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="snow-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Vinteropbevaring</Text>
                </View>

                <View style={styles.transportCard}>
                  <Text style={[styles.transportHintText, { fontWeight: "900" }]}>
                    Status: {winterStorage.workflowStatusLabel}
                  </Text>
                  <View style={styles.transportInlineRow}>
                    <Ionicons name="home-outline" size={14} color={styles._iconMuted.color} />
                    <Text style={styles.transportInlineText}>
                      Opbevaring: {winterStorage.storageTypeLabel}
                    </Text>
                  </View>
                  <View style={styles.transportInlineRow}>
                    <Ionicons name="log-in-outline" size={14} color={styles._iconMuted.color} />
                    <Text style={styles.transportInlineText}>
                      Indlevering: {winterStorage.logistics.intakeMethodLabel}
                    </Text>
                  </View>
                  <View style={styles.transportInlineRow}>
                    <Ionicons name="log-out-outline" size={14} color={styles._iconMuted.color} />
                    <Text style={styles.transportInlineText}>
                      Udlevering: {winterStorage.logistics.returnMethodLabel}
                    </Text>
                  </View>
                  {winterStorage.logistics.haulOut ? (
                    <View style={styles.transportInlineRow}>
                      <Ionicons name="arrow-up-circle-outline" size={14} color={styles._iconMuted.color} />
                      <Text style={styles.transportInlineText}>Kræver ophejsning</Text>
                    </View>
                  ) : null}
                  {winterStorage.logistics.launch ? (
                    <View style={styles.transportInlineRow}>
                      <Ionicons name="arrow-down-circle-outline" size={14} color={styles._iconMuted.color} />
                      <Text style={styles.transportInlineText}>Søsætning er valgt</Text>
                    </View>
                  ) : null}
                  {winterStorage.dates.startDate || winterStorage.dates.expectedEndDate ? (
                    <View style={styles.transportInlineRow}>
                      <Ionicons name="calendar-outline" size={14} color={styles._iconMuted.color} />
                      <Text style={styles.transportInlineText}>
                        {winterStorage.dates.startDate
                          ? `Starter ${new Date(winterStorage.dates.startDate).toLocaleDateString("da-DK")}`
                          : "Startdato ikke angivet"}
                        {winterStorage.dates.expectedEndDate
                          ? ` · Slutter ${new Date(winterStorage.dates.expectedEndDate).toLocaleDateString("da-DK")}`
                          : ""}
                      </Text>
                    </View>
                  ) : null}
                  {!!winterStorage.dates.returnTiming ? (
                    <View style={styles.transportInlineRow}>
                      <Ionicons name="time-outline" size={14} color={styles._iconMuted.color} />
                      <Text style={styles.transportInlineText}>
                        {winterStorage.dates.returnTiming}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {(winterStorageAddOnsText ||
                  winterStorage.services.repairsRequested ||
                  winterStorage.services.serviceNote ||
                  winterStorage.services.repairsNote) && (
                  <View style={styles.transportCard}>
                    {!!winterStorageAddOnsText && (
                      <Text style={styles.transportHintText}>Tilvalg: {winterStorageAddOnsText}</Text>
                    )}
                    {!!winterStorage.services.serviceNote && (
                      <Text style={[styles.transportInlineText, { marginTop: winterStorageAddOnsText ? 8 : 0 }]}>
                        {winterStorage.services.serviceNote}
                      </Text>
                    )}
                    {winterStorage.services.repairsRequested ? (
                      <Text style={[styles.transportInlineText, { marginTop: 8 }]}>
                        Reparationer må udføres under opbevaringen.
                      </Text>
                    ) : null}
                    {!!winterStorage.services.repairsNote && (
                      <Text style={[styles.transportInlineText, { marginTop: 4 }]}>
                        {winterStorage.services.repairsNote}
                      </Text>
                    )}
                  </View>
                )}

                {(winterStorage.pricing.totalEstimate != null ||
                  winterStorage.pricing.deposit != null ||
                  winterStorage.fileCategorySummary.length > 0) && (
                  <View style={styles.transportCard}>
                    <Text style={[styles.transportHintText, { fontWeight: "900" }]}>Pris & dokumentation</Text>
                    <View style={styles.transportInlineRow}>
                      <Ionicons name="cash-outline" size={14} color={styles._iconMuted.color} />
                      <Text style={styles.transportInlineText}>
                        Grundpris: {formatKrOrDash(winterStorage.pricing.baseStoragePrice)}
                      </Text>
                    </View>
                    <View style={styles.transportInlineRow}>
                      <Ionicons name="car-outline" size={14} color={styles._iconMuted.color} />
                      <Text style={styles.transportInlineText}>
                        Logistik: {formatKrOrDash(winterStorage.pricing.logisticsPrice)}
                      </Text>
                    </View>
                    <View style={styles.transportInlineRow}>
                      <Ionicons name="wallet-outline" size={14} color={styles._iconMuted.color} />
                      <Text style={styles.transportInlineText}>
                        Depositum: {formatKrOrDash(winterStorage.pricing.deposit)}
                      </Text>
                    </View>
                    <View style={styles.transportInlineRow}>
                      <Ionicons name="receipt-outline" size={14} color={styles._iconMuted.color} />
                      <Text style={styles.transportInlineText}>
                        Estimat: {formatKrOrDash(winterStorage.pricing.totalEstimate)}
                      </Text>
                    </View>

                    {winterStorage.fileCategorySummary.length > 0 ? (
                      <Text style={[styles.transportInlineText, { marginTop: 8 }]}>
                        Dokumentkategorier:{" "}
                        {winterStorage.fileCategorySummary
                          .map((item) => `${item.label} (${item.count})`)
                          .join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                )}
              </View>
            </>
          )}

          {/* ✅ CLICKABLE BOAT */}
          {!!boat && (
            <>
              <View style={styles.divider} />
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={onOpenBoat}
                disabled={!onOpenBoat || saving}
                style={styles.boatPressable}
              >
                <View style={styles.boatHeaderRow}>
                  <View style={styles.sectionTitleRow}>
                    <Ionicons name="boat-outline" size={18} color={styles._iconMuted.color} />
                    <Text style={styles.sectionTitle}>Båd</Text>
                  </View>

                  <View style={styles.boatRight}>
                    <Text style={styles.boatLink}>Se båd</Text>
                    <Ionicons name="chevron-forward" size={16} color={styles._iconMuted.color} />
                  </View>
                </View>

                <Text style={styles.sectionText}>
                  {boat.name || "Båd"}
                  {!!boat.model ? ` • ${boat.model}` : ""}
                  {!!boat.year ? ` • ${boat.year}` : ""}
                </Text>
              </TouchableOpacity>
            </>
          )}

          {!!job.locationParsed && !hideLocationSectionForTransport && (
            <>
              <View style={styles.divider} />
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="location-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Placering</Text>
                </View>

                {shouldLimitHistoricDetails ? (
                  <Text style={styles.sectionText}>
                    {coarseLocationLabel || "Placering skjult på afsluttede opgaver."}
                  </Text>
                ) : compactLocationLabel ? (
                  <Text style={styles.sectionText}>{compactLocationLabel}</Text>
                ) : null}

                <View style={styles.transportInlineRow}>
                  <Ionicons
                    name={getTransportModeIcon(transportMode ?? (ownerDeliversBoat ? "dropoff" : "pickup"))}
                    size={14}
                    color={styles._iconMuted?.color || "#8A9BAD"}
                  />
                  <Text style={styles.transportInlineText}>
                    {getTransportModeDisplayLabel(
                      transportMode ?? (ownerDeliversBoat ? "dropoff" : "pickup"),
                      { ownerDeliveryDistanceKm }
                    )}
                  </Text>
                </View>

                {shouldLimitHistoricDetails ? (
                  <View style={styles.privacyNotice}>
                    <Ionicons name="shield-checkmark-outline" size={16} color="#0B5FA5" />
                    <Text style={styles.privacyNoticeText}>
                      Detaljeret placering og kortpreview skjules på afsluttede opgaver.
                    </Text>
                  </View>
                ) : (
                  <>
                    <View style={styles.mapCard}>
                      <MapView
                        pointerEvents="none"
                        style={styles.map}
                        initialRegion={{
                          latitude: job.locationParsed.lat,
                          longitude: job.locationParsed.lng,
                          latitudeDelta: 0.02,
                          longitudeDelta: 0.02,
                        }}
                      >
                        <Marker
                          coordinate={{
                            latitude: job.locationParsed.lat,
                            longitude: job.locationParsed.lng,
                          }}
                        />
                      </MapView>

                      <TouchableOpacity onPress={openRoute} style={styles.mapCta} activeOpacity={0.9}>
                        <Ionicons name="navigate-outline" size={16} color={styles._iconText.color} />
                        <Text style={styles.mapCtaText}>Åbn rute</Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.tinyNote}>Lokation vises som preview. Åbn rute for navigation.</Text>
                  </>
                )}
              </View>
            </>
          )}

          {/* Samtale på eget bud — kun mekaniker */}
          {!isOwner && myBidData?.id ? (
            <>
              <View style={styles.divider} />
              <View style={{ paddingHorizontal: 18, paddingVertical: 14, gap: 10 }}>
                <Text style={{ fontSize: 15, fontWeight: "900", color: "#0f1f2a" }}>
                  Samtale om dit bud
                </Text>
                <BidCommentThread
                  bidId={myBidData.id}
                  requestId={job?.id}
                  bidMessage={myBidData.message || ""}
                  providerName={myBidData.providerName || "Dig"}
                  providerAvatar={myBidData.providerAvatar || null}
                  isOwner={false}
                  isAccepted={String(myBidData.status || "").toLowerCase() === "accepted"}
                />
              </View>
            </>
          ) : null}

          {canWithdrawMyBid && onWithdrawMyBid ? (
            <>
              <View style={styles.divider} />
              <View style={styles.sectionActions}>
                <TouchableOpacity style={styles.dangerBtn} onPress={onWithdrawMyBid} disabled={saving} activeOpacity={0.9}>
                  <View style={styles.btnRow}>
                    <Ionicons name="arrow-undo-outline" size={18} color={styles._iconDanger.color} />
                    <Text style={styles.dangerBtnText}>Træk bud tilbage</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </>
          ) : null}

          {/* Bud sektion */}
          {canSeeBids ? (
            <>
              <View style={styles.divider} />
              <View
                onLayout={(e) => {
                  const y = e?.nativeEvent?.layout?.y ?? 0;
                  bidsYRef.current = y;
                }}
                style={styles.bidsSection}
              >
                <View style={styles.bidsHeaderRow}>
                  <Text style={styles.bidsTitle}>Bud ({sortedBids.length})</Text>
                  {!!sortedBids.length && canOpenBidDetails ? (
                    <Text style={styles.bidsHint}>Tryk på et bud for detaljer</Text>
                  ) : null}
                </View>
                {shouldMaskBidderIdentity ? (
                  <Text style={styles.tinyNote}>
                    Modpartsoplysninger skjules på afsluttede opgaver.
                  </Text>
                ) : null}

                {sortedBids.length > 0 && !shouldMaskBidderIdentity ? (
                  <View style={styles.bidSortRow}>
                    {BID_SORT_OPTIONS.map((option) => {
                      const active = option.key === bidSortMode;
                      return (
                        <TouchableOpacity
                          key={option.key}
                          style={[styles.bidSortBtn, active && styles.bidSortBtnActive]}
                          onPress={() => onChangeBidSort?.(option.key)}
                          activeOpacity={0.9}
                        >
                          <Text
                            style={[
                              styles.bidSortBtnText,
                              active && styles.bidSortBtnTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}

                {!hasBids ? (
                  <View style={styles.bidsEmpty}>
                    <Ionicons name="pricetag-outline" size={22} color={styles._iconMuted.color} />
                    <Text style={styles.bidsEmptyTitle}>Ingen bud endnu</Text>
                    <Text style={styles.bidsEmptySub}>Når en mekaniker byder, dukker det op her.</Text>
                  </View>
                ) : (
                  <View style={styles.bidsList}>{sortedBids.map((b) => renderBidCard(b))}</View>
                )}
              </View>
            </>
          ) : null}

          {canCancelRequest && cancelHandler ? (
            <>
              <View style={styles.divider} />
              <View style={styles.sectionActions}>
                <TouchableOpacity style={styles.dangerBtn} onPress={cancelHandler} disabled={saving} activeOpacity={0.9}>
                  <View style={styles.btnRow}>
                    <Ionicons name="close-circle-outline" size={18} color={styles._iconDanger.color} />
                    <Text style={styles.dangerBtnText}>{cancelActionLabel || "Annullér opgave"}</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </>
          ) : null}

          {!canDeleteIcon && P?.canDeleteRequest ? (
            <>
              <View style={styles.divider} />
              <View style={styles.sectionActions}>
                <TouchableOpacity style={styles.dangerBtn} onPress={onDeleteRequest} disabled={saving} activeOpacity={0.9}>
                  <View style={styles.btnRow}>
                    <Ionicons name="trash-outline" size={18} color={styles._iconDanger.color} />
                    <Text style={styles.dangerBtnText}>Slet opgave</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>

      {/* Sticky bottom bar */}
      {!keyboardOpen ? (
        <View style={styles.bottomBar}>
          <View style={styles.bottomLeft}>
            {priceLabel && priceLabel !== "—" && (
              <Text style={styles.bottomPrice}>{priceLabel}</Text>
            )}
            {primaryCta?.action !== "bid" ? (
              <Text style={styles.bottomSub} numberOfLines={1}>
                {deadlineLabel ? `Deadline: ${deadlineLabel}` : "Detaljer"}
              </Text>
            ) : null}
          </View>

          <TouchableOpacity
            style={[styles.ctaBtn, saving && styles.ctaBtnDisabled]}
            onPress={onPrimaryPress}
            disabled={saving}
            activeOpacity={0.9}
          >
            <View style={styles.btnRow}>
              {primaryCta?.action !== "scroll_bids" ? (
                <Ionicons
                  name={
                    primaryCta?.action === "bid"
                      ? "paper-plane-outline"
                      : primaryCta?.action === "start"
                      ? "play-outline"
                      : primaryCta?.action === "complete"
                      ? "checkmark-done-outline"
                      : primaryCta?.action === "status"
                      ? "time-outline"
                      : primaryCta?.action === "chat"
                      ? "chatbubble-ellipses-outline"
                      : primaryCta?.action === "route"
                      ? "navigate-outline"
                      : "checkmark-outline"
                  }
                  size={18}
                  color={styles._iconOnPrimary.color}
                />
              ) : null}
              <Text style={styles.ctaBtnText}>{primaryCta?.label || "OK"}</Text>
            </View>
          </TouchableOpacity>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
