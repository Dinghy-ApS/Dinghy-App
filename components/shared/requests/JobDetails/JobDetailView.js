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
import styles from "../../../../styles/shared/requests/jobDetailStyles";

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
}) {
  const bidsYRef = useRef(0);
  const bidSectionYRef = useRef(0);
  const bidPriceInputYRef = useRef(0);
  const bidMessageInputYRef = useRef(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [focusedBidInput, setFocusedBidInput] = useState(null);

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
  const compactTypeLabelValue = useMemo(
    () => compactTypeLabel(selectedServicesText || job?.service_name || ""),
    [selectedServicesText, job?.service_name]
  );
  const canToggleDescription = descriptionLineCount > DESCRIPTION_COLLAPSED_LINES;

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
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter job…</Text>
      </View>
    );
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

  const renderBidCard = (b) => {
    const id = String(b?.id || "");
    const status = String(b?.status || "active").toLowerCase();
    const isAccepted = status === "accepted";
    const isRejected = status === "rejected";
    const bidDistanceLabel = formatDistanceLabel(b?.distance_km_from_job);
    const hasBidDistance = !!bidDistanceLabel;

    const providerName =
      b?.provider?.name ||
      b?.provider_name ||
      b?.company_name ||
      b?.full_name ||
      "Mekaniker";

    const avatar = b?.provider?.avatar || null;
    const rating = Number(b?.provider_rating_value ?? b?.provider?.avgRating ?? b?.avg_rating ?? 0);
    const reviewCount = Number(
      b?.provider_review_count_value ?? b?.provider?.reviewCount ?? b?.rating_count ?? 0
    );

    const bidPrice = DKK(b?.price);
    const delivery = bidDeliveryInfo(b);

    return (
      <TouchableOpacity
        key={id}
        activeOpacity={0.92}
        onPress={() => onPressBid?.(b)}
        disabled={!onPressBid || saving}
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

        {!!b?.message ? (
          <View style={styles.bidMessageBox}>
            <Text style={styles.bidMessage} numberOfLines={2}>
              {b.message}
            </Text>
          </View>
        ) : null}

        {ownerDeliversBoat && (delivery.label || delivery.hasCoords) ? (
          <View style={[styles.bidMessageBox, styles.bidDeliveryBox]}>
            <View style={styles.bidDeliveryHeader}>
              <Ionicons name="location-outline" size={14} color={styles._iconPrimary.color} />
              <Text style={styles.bidDeliveryTitle}>Afleveringssted</Text>
              {Number.isFinite(delivery.distanceKm) ? (
                <Text style={styles.bidDeliveryDistance}>{delivery.distanceKm.toFixed(1)} km</Text>
              ) : null}
            </View>
            <Text style={styles.bidMessage} numberOfLines={2}>
              {delivery.label || "Lokation valgt i kort"}
            </Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const showTopChat = Boolean(P?.canOpenChat && openChat);
  const showTopStatus = Boolean(P?.canOpenStatus && onOpenStatus);
  const showTopCancel = Boolean(P?.canCancelAsProvider && onCancelProvider);

  // ✅ NYT: edit-ikon kun når allowed + handler findes
  const showTopEdit = Boolean(canEditIcon && onEditRequest);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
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
                  onPress={onCancelProvider}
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
              <Ionicons
                name="checkmark-circle-outline"
                size={18}
                color={styles._iconSuccess?.color ?? "#16A34A"}
              />
              <Text style={styles.flashText}>{flash}</Text>
            </View>
          )}

          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeaderLeft}>
              <Text style={styles.title} numberOfLines={2}>
                {title}
              </Text>
              {!!createdLabel && <Text style={styles.created}>Oprettet: {createdLabel}</Text>}
              {!!compactLocationLabel && (
                <Text style={styles.subtle} numberOfLines={2}>
                  {compactLocationLabel}
                </Text>
              )}
            </View>

            <StatusPill status={P?.status || job.status} />
          </View>

          {/* Facts */}
          <View style={styles.factsRow}>
            <View style={styles.fact}>
              <View style={styles.factIconWrap}>
                <Ionicons name="cash-outline" size={18} color={styles._iconPrimary.color} />
              </View>
              <Text style={styles.factLabel}>Budget</Text>
              <Text style={styles.factValue}>{priceLabel}</Text>
            </View>

            <View style={styles.factDivider} />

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

          <View style={styles.divider} />
          <View style={styles.section}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="swap-horizontal-outline" size={18} color={styles._iconMuted.color} />
              <Text style={styles.sectionTitle}>Transport</Text>
            </View>

            <View style={styles.transportCard}>
              <View
                style={[
                  styles.transportModePill,
                  ownerDeliversBoat ? styles.transportModePillOwnerDelivers : styles.transportModePillMechanicComes,
                ]}
              >
                <Ionicons
                  name={ownerDeliversBoat ? "car-outline" : "home-outline"}
                  size={14}
                  color={styles._iconPrimary?.color || "#0A84FF"}
                />
                <Text
                  style={[
                    styles.transportModePillText,
                    ownerDeliversBoat
                      ? styles.transportModePillTextOwnerDelivers
                      : styles.transportModePillTextMechanicComes,
                  ]}
                >
                  {ownerDeliversBoat ? "Bådejer afleverer båden" : "Mekaniker kommer til båden"}
                </Text>
              </View>

              {ownerDeliversBoat ? (
                <>
                  <Text style={styles.transportHintText}>
                    {Number.isFinite(Number(ownerDeliveryDistanceKm))
                      ? `Bådejeren afleverer max ${Math.round(ownerDeliveryDistanceKm)} km fra bådens lokation.`
                      : "Bådejeren afleverer efter aftale med mekanikeren."}
                  </Text>

                  {isProviderView ? (
                    <Text style={styles.transportHintText}>
                      {selectedBidDeliverySummary
                        ? `Valgt afleveringssted: ${selectedBidDeliverySummary}`
                        : "Vælg afleveringssted på kortet før du sender dit bud."}
                    </Text>
                  ) : null}
                </>
              ) : (
                <Text style={styles.transportHintText}>
                  Mekanikeren kører til bådens lokation for at udføre opgaven.
                </Text>
              )}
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
                  <Text style={styles.sectionTitle}>Her skal du være</Text>
                </View>

                {!!compactLocationLabel && <Text style={styles.sectionText}>{compactLocationLabel}</Text>}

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
              </View>
            </>
          )}

          {/* Provider: afgiv bud */}
          {P?.canBid && (
            <>
              <View style={styles.divider} />
              <View
                style={styles.section}
                onLayout={(e) => {
                  bidSectionYRef.current = e?.nativeEvent?.layout?.y ?? 0;
                }}
              >
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="pricetag-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Afgiv dit bud</Text>
                </View>

                {!!myBid && (
                  <View style={styles.myBidRow}>
                    <Text style={[styles.myBidText, styles.myBidTextInline]} numberOfLines={1}>
                      Dit aktive bud: <Text style={styles.myBidStrong}>{myBid}</Text>
                    </Text>

                    {canWithdrawMyBid ? (
                      <TouchableOpacity
                        onPress={onWithdrawMyBid}
                        style={styles.myBidActionBtn}
                        activeOpacity={0.9}
                        disabled={saving}
                      >
                        <Ionicons name="arrow-undo-outline" size={16} color={styles._iconDanger.color} />
                        <Text style={styles.myBidActionText}>Træk tilbage</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                )}

                {ownerDeliversBoat ? (
                  <View style={styles.transportBidCard}>
                    <View style={styles.transportBidHeader}>
                      <Ionicons name="location-outline" size={16} color={styles._iconPrimary.color} />
                      <Text style={styles.transportBidTitle}>Afleveringslokation</Text>
                    </View>
                    <Text style={styles.transportBidHint}>
                      Skriv adresse og vælg et forslag, eller vælg lokationen direkte på kortet.
                    </Text>
                    <View style={styles.transportBidInputRow}>
                      <Ionicons name="search-outline" size={18} color={styles._iconPrimary.color} />
                      <TextInput
                        style={styles.transportBidInput}
                        placeholder="Skriv afleveringsadresse"
                        value={bidDeliveryAddress}
                        onChangeText={onChangeBidDeliveryAddress}
                        editable={!saving}
                        autoCorrect={false}
                        autoCapitalize="none"
                        returnKeyType="done"
                        onSubmitEditing={onUseBidDeliveryAddress}
                      />
                    </View>

                    {bidDeliverySuggestLoading ? (
                      <View style={styles.transportBidStateRow}>
                        <ActivityIndicator size="small" color={styles._iconPrimary.color} />
                        <Text style={styles.transportBidStateText}>Søger adresser…</Text>
                      </View>
                    ) : null}

                    {!!bidDeliverySuggestError ? (
                      <Text style={styles.transportBidErrorText}>{bidDeliverySuggestError}</Text>
                    ) : null}

                    {bidDeliverySuggestions.length > 0 ? (
                      <View style={styles.transportBidSuggestionsList}>
                        {bidDeliverySuggestions.map((item, idx) => (
                          <TouchableOpacity
                            key={item.id}
                            style={[
                              styles.transportBidSuggestionRow,
                              idx === bidDeliverySuggestions.length - 1 &&
                                styles.transportBidSuggestionRowLast,
                            ]}
                            activeOpacity={0.9}
                            onPress={() => onSelectBidDeliverySuggestion(item)}
                            disabled={saving}
                          >
                            <View style={styles.transportBidSuggestionIconWrap}>
                              <Ionicons
                                name="location-outline"
                                size={15}
                                color={styles._iconPrimary.color}
                              />
                            </View>
                            <View style={styles.transportBidSuggestionTextWrap}>
                              <Text style={styles.transportBidSuggestionTitle} numberOfLines={1}>
                                {item.shortLabel || item.label}
                              </Text>
                              {item.shortLabel && item.shortLabel !== item.label ? (
                                <Text style={styles.transportBidSuggestionSubtitle} numberOfLines={1}>
                                  {item.label}
                                </Text>
                              ) : null}
                            </View>
                          </TouchableOpacity>
                        ))}
                      </View>
                    ) : null}

                    <Text style={styles.transportBidText}>
                      {selectedBidDeliverySummary
                        ? `Valgt afleveringssted: ${selectedBidDeliverySummary}`
                        : "Vælg hvor bådejeren skal aflevere båden, før du sender buddet."}
                    </Text>
                    <View style={styles.transportBidActions}>
                      <TouchableOpacity
                        onPress={onUseBidDeliveryAddress}
                        style={[styles.transportBidBtn, styles.transportBidAddressBtn]}
                        activeOpacity={0.9}
                        disabled={saving || resolvingBidDeliveryAddress}
                      >
                        {resolvingBidDeliveryAddress ? (
                          <ActivityIndicator size="small" color={styles._iconPrimary.color} />
                        ) : (
                          <Ionicons name="pin-outline" size={16} color={styles._iconPrimary.color} />
                        )}
                        <Text style={styles.transportBidBtnText}>
                          {resolvingBidDeliveryAddress ? "Finder adresse..." : "Brug adressen"}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={onOpenBidDeliveryMap}
                        style={styles.transportBidBtn}
                        activeOpacity={0.9}
                        disabled={saving}
                      >
                        <Ionicons name="map-outline" size={16} color={styles._iconPrimary.color} />
                        <Text style={styles.transportBidBtnText}>
                          {selectedBidDeliverySummary ? "Skift på kort" : "Vælg på kort"}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}

                {/* ── Pristype toggle ─────────────────────────────── */}
                <View style={styles.priceTypeRow}>
                  <TouchableOpacity
                    style={[styles.priceTypeBtn, priceType === "fixed" && styles.priceTypeBtnActive]}
                    onPress={() => !saving && setPriceType("fixed")}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name="pricetag-outline"
                      size={14}
                      color={priceType === "fixed" ? styles._iconOnPrimary.color : styles._iconMuted.color}
                    />
                    <Text style={[styles.priceTypeTxt, priceType === "fixed" && styles.priceTypeTxtActive]}>
                      Fast pris
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.priceTypeBtn, priceType === "hourly" && styles.priceTypeBtnActive]}
                    onPress={() => !saving && setPriceType("hourly")}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name="time-outline"
                      size={14}
                      color={priceType === "hourly" ? styles._iconOnPrimary.color : styles._iconMuted.color}
                    />
                    <Text style={[styles.priceTypeTxt, priceType === "hourly" && styles.priceTypeTxtActive]}>
                      Timepris
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* ── Fast pris ───────────────────────────────────── */}
                {priceType === "fixed" && (
                  <TextInput
                    ref={priceRef}
                    style={styles.input}
                    placeholder="Fast pris (DKK)"
                    keyboardType="numeric"
                    value={fixedPrice}
                    onChangeText={setFixedPrice}
                    onLayout={(e) => {
                      bidPriceInputYRef.current = e?.nativeEvent?.layout?.y ?? 0;
                    }}
                    onFocus={() => {
                      setFocusedBidInput("price");
                      scrollBidSectionIntoView("price");
                    }}
                    editable={!saving}
                    returnKeyType="next"
                  />
                )}

                {/* ── Timepris ────────────────────────────────────── */}
                {priceType === "hourly" && (
                  <>
                    <TextInput
                      ref={priceRef}
                      style={styles.input}
                      placeholder="Timepris (DKK/time)"
                      keyboardType="numeric"
                      value={hourlyRate}
                      onChangeText={setHourlyRate}
                      onLayout={(e) => {
                        bidPriceInputYRef.current = e?.nativeEvent?.layout?.y ?? 0;
                      }}
                      onFocus={() => {
                        setFocusedBidInput("price");
                        scrollBidSectionIntoView("price");
                      }}
                      editable={!saving}
                      returnKeyType="next"
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Estimeret antal timer"
                      keyboardType="decimal-pad"
                      value={estimatedHours}
                      onChangeText={setEstimatedHours}
                      editable={!saving}
                      returnKeyType="next"
                    />
                    {!!hourlyRate && !!estimatedHours &&
                      Number(hourlyRate) > 0 && Number(estimatedHours) > 0 && (
                        <Text style={styles.bidEstimateText}>
                          Estimeret arbejdspris:{" "}
                          {DKK(Math.round(Number(hourlyRate) * Number(estimatedHours)))}
                        </Text>
                      )}
                  </>
                )}

                {/* ── Tillæg: transport ───────────────────────────── */}
                <BidAddon
                  label="Transport-tillæg"
                  icon="car-outline"
                  value={transportCost}
                  onChangeValue={setTransportCost}
                  saving={saving}
                  styles={styles}
                />

                {/* ── Tillæg: materialer ──────────────────────────── */}
                <BidAddon
                  label="Materialer"
                  icon="construct-outline"
                  value={materialsCost}
                  onChangeValue={setMaterialsCost}
                  saving={saving}
                  styles={styles}
                />

                {/* ── Samlet pris ─────────────────────────────────── */}
                <BidTotalRow
                  priceType={priceType}
                  fixedPrice={fixedPrice}
                  hourlyRate={hourlyRate}
                  estimatedHours={estimatedHours}
                  transportCost={transportCost}
                  materialsCost={materialsCost}
                  styles={styles}
                />

                {/* ── Besked ──────────────────────────────────────── */}
                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  placeholder="Besked til ejeren (valgfrit)"
                  multiline
                  value={message}
                  onChangeText={setMessage}
                  onLayout={(e) => {
                    bidMessageInputYRef.current = e?.nativeEvent?.layout?.y ?? 0;
                  }}
                  onFocus={() => {
                    setFocusedBidInput("message");
                    scrollBidSectionIntoView("message");
                  }}
                  editable={!saving}
                />
              </View>
            </>
          )}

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
                  {!!sortedBids.length ? <Text style={styles.bidsHint}>Tryk på et bud for detaljer</Text> : null}
                </View>

                {sortedBids.length > 0 ? (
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
            <Text style={styles.bottomPrice}>{priceLabel}</Text>
            <Text style={styles.bottomSub} numberOfLines={1}>
              {deadlineLabel ? `Deadline: ${deadlineLabel}` : "Detaljer"}
            </Text>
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
