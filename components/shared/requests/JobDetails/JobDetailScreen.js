// components/shared/requests/JobDetails/JobDetailScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DinghyAlert from "../../../../services/DinghyAlert";
import { useRoute, useNavigation, useFocusEffect } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../../../supabase";
import * as Location from "expo-location";

import JobDetailView from "./JobDetailView";
import useJobDetailData from "./useJobDetailData";
import { computeViewerRole, derivePermissions, getPrimaryCta, getProviderId } from "./jobDetail.utils";
import { searchAddressSuggestions } from "../../../../services/maps/addressAutocomplete";

import {
  DKK,
  formatRelativeTimeDa,
  isWinterStorageRequest,
  normalizeServiceRequest,
  openMapsRoute,
  placeBid,
  updateBid, // ✅ NY
  withdrawBid, // ✅ NY
  updateJobStatus,
  cancelAssignedJob,
  moneyOrNull,
  proposeTime,
  confirmTime,
  reproposeTime,
  softDeleteServiceRequest,
  cancelConfirmedRequestAsOwner,
} from "../../../../services/requestsService";
import {
  getOwnerCancellationPreview,
  getProviderCancellationPreview,
} from "../../../../constants/cancellationPolicy";
import { captureAppointmentConfirmed } from "../../../../lib/analytics";

const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  return toNum(v);
}

function haversineKm(aLat, aLng, bLat, bLng) {
  const lat1 = toNum(aLat);
  const lon1 = toNum(aLng);
  const lat2 = toNum(bLat);
  const lon2 = toNum(bLng);
  if ([lat1, lon1, lat2, lon2].some((v) => v == null)) return null;
  if (Math.abs(lat1) > 90 || Math.abs(lat2) > 90 || Math.abs(lon1) > 180 || Math.abs(lon2) > 180) {
    return null;
  }
  if (
    (Math.abs(lat1) < 0.000001 && Math.abs(lon1) < 0.000001) ||
    (Math.abs(lat2) < 0.000001 && Math.abs(lon2) < 0.000001)
  ) {
    return null;
  }

  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  return Number((R * c).toFixed(1));
}

function normalizePickedLocation(value) {
  if (!value || typeof value !== "object") return null;
  const lat = toNum(value.lat ?? value.latitude);
  const lng = toNum(value.lng ?? value.longitude);
  if (lat == null || lng == null) return null;
  const label = String(value.label || value.address || "").trim();
  return { lat, lng, label: label || "" };
}

function formatMinorDkk(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "0 kr.";
  return `${new Intl.NumberFormat("da-DK").format(Math.round(amount / 100))} kr.`;
}

export default function JobDetailScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const queryClient = useQueryClient();

  const jobId = route?.params?.jobId;
  const navViewAs = route?.params?.viewAs;
  const focus = route?.params?.focus; // "bids"
  const flashParam = route?.params?.flash;

  const scrollRef = useRef(null);
  const priceRef = useRef(null);
  const flashTimeoutRef = useRef(null);

  const [priceType, setPriceType] = useState("fixed");
  const [fixedPrice, setFixedPrice] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");
  const [estimatedHours, setEstimatedHours] = useState("");
  const [transportCost, setTransportCost] = useState("");
  const [materialsCost, setMaterialsCost] = useState("");
  const [message, setMessage] = useState("");
  const didInitBidFormRef = useRef(false);
  const [descExpanded, setDescExpanded] = useState(false);

  const [flash, setFlash] = useState("");
  const [bidSortMode, setBidSortMode] = useState("cheapest");
  const [bidDeliveryLocation, setBidDeliveryLocation] = useState(null);
  const [bidDeliveryAddress, setBidDeliveryAddress] = useState("");
  const [bidDeliverySuggestions, setBidDeliverySuggestions] = useState([]);
  const [bidDeliverySuggestLoading, setBidDeliverySuggestLoading] = useState(false);
  const [bidDeliverySuggestError, setBidDeliverySuggestError] = useState("");
  const [resolvingBidDeliveryAddress, setResolvingBidDeliveryAddress] = useState(false);

  const suppressBidDeliverySuggestRef = useRef(false);
  const bidDeliverySuggestReqRef = useRef(0);

  const navigateInChain = useCallback(
    (screenName, params = undefined) => {
      const navs = [];
      let nav = navigation;
      while (nav) {
        navs.push(nav);
        nav = nav.getParent?.();
      }

      // prøv current -> parents
      for (const n of navs) {
        try {
          n.navigate(screenName, params);
          return true;
        } catch {
          // prøv næste navigator
        }
      }

      // fallback: prøv igen på root (sidste parent)
      const rootNav = navs[navs.length - 1];
      if (rootNav) {
        try {
          rootNav.navigate(screenName, params);
          return true;
        } catch {
          return false;
        }
      }

      return false;
    },
    [navigation]
  );

  const showFlashMessage = useCallback((message, duration = 4000) => {
    if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
    setFlash(String(message || ""));
    flashTimeoutRef.current = setTimeout(() => setFlash(""), duration);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  // Reload job data when returning from PlaceBidScreen
  const mountedRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!mountedRef.current) {
        mountedRef.current = true;
        return;
      }
      reload();
    }, [reload])
  );

  // flash banner (from params)
  useEffect(() => {
    if (!flashParam) return;

    showFlashMessage(String(flashParam), 6000);
    // clear param
    navigation.setParams({ flash: undefined });
  }, [flashParam, navigation, showFlashMessage]);

  const { uid, catalogMap, jobRaw, boat, bids, reviewed, loading, saving, setSaving, reload } =
    useJobDetailData(jobId);

  const job = useMemo(() => normalizeServiceRequest(jobRaw, catalogMap), [jobRaw, catalogMap]);
  const createdLabel = useMemo(() => formatRelativeTimeDa(jobRaw?.created_at), [jobRaw?.created_at]);

  useEffect(() => {
    setBidDeliveryLocation(null);
    setBidDeliveryAddress("");
    setBidDeliverySuggestions([]);
    setBidDeliverySuggestError("");
    setBidDeliverySuggestLoading(false);
    setResolvingBidDeliveryAddress(false);
  }, [job?.id]);

  const inferredRole = useMemo(() => computeViewerRole(job, uid), [job, uid]);
  const role = useMemo(
    () => navViewAs || (inferredRole === "otherProvider" ? "provider" : inferredRole),
    [navViewAs, inferredRole]
  );

  const P = useMemo(() => derivePermissions(job, role, uid, { reviewedFlag: reviewed }), [job, role, uid, reviewed]);

  const invalidateRequestQueries = useCallback(async () => {
    const ownerId = String(job?.owner_id ?? jobRaw?.owner_id ?? "").trim();
    const providerId = String(getProviderId(job) ?? getProviderId(jobRaw) ?? "").trim();
    const invalidations = [];

    if (ownerId) {
      invalidations.push(queryClient.invalidateQueries({ queryKey: ["ownerRequestsPages", ownerId] }));
      invalidations.push(queryClient.invalidateQueries({ queryKey: ["ownerRequests", ownerId] }));
    }

    if (providerId) {
      invalidations.push(queryClient.invalidateQueries({ queryKey: ["assignedJobs", providerId] }));
    }

    await Promise.all(invalidations);
  }, [job, jobRaw, queryClient]);

  const myBidRow = useMemo(() => {
    if (!uid) return null;

    return (
      (bids || []).find(
        (b) =>
          String(b.provider_id) === String(uid) &&
          String(b.status || "active").toLowerCase() === "active"
      ) || null
    );
  }, [bids, uid]);

  const bidsCount = useMemo(() => (Array.isArray(bids) ? bids.length : 0), [bids]);

  useEffect(() => {
    if (!myBidRow?.id || didInitBidFormRef.current) return;
    didInitBidFormRef.current = true;
    const pt = myBidRow.price_type === "hourly" ? "hourly" : "fixed";
    setPriceType(pt);
    setFixedPrice(pt === "fixed" ? String(myBidRow.price ?? "") : "");
    setHourlyRate(pt === "hourly" ? String(myBidRow.hourly_rate ?? "") : "");
    setEstimatedHours(pt === "hourly" ? String(myBidRow.estimated_hours ?? "") : "");
    setTransportCost(myBidRow.transport_cost > 0 ? String(myBidRow.transport_cost) : "");
    setMaterialsCost(myBidRow.materials_cost > 0 ? String(myBidRow.materials_cost) : "");
    setMessage(myBidRow.message ?? "");
  }, [myBidRow]);

  const ownerDeliversBoat = useMemo(
    () => Boolean(job?.owner_delivers_boat ?? job?.ownerDeliversBoat),
    [job?.owner_delivers_boat, job?.ownerDeliversBoat]
  );
  const ownerDeliveryDistanceKm = useMemo(() => {
    const val = toNum(job?.owner_delivery_distance_km ?? job?.ownerDeliveryDistanceKm);
    return val != null && val > 0 ? val : null;
  }, [job?.owner_delivery_distance_km, job?.ownerDeliveryDistanceKm]);

  const title = job?.title || job?.payload?.title || job?.service_name || "Opgave";
  const locationLabel = job?.locationParsed?.label || "";

  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;

  const applyBidDeliverySuggestion = useCallback((suggestion) => {
    const lat = toFiniteOrNull(suggestion?.lat);
    const lng = toFiniteOrNull(suggestion?.lng);
    if (lat == null || lng == null) return false;

    const label = String(suggestion?.label || "").trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    suppressBidDeliverySuggestRef.current = true;
    setBidDeliveryAddress(label);
    setBidDeliveryLocation({ lat, lng, label });
    setBidDeliverySuggestions([]);
    setBidDeliverySuggestError("");
    return true;
  }, []);

  const onChangeBidDeliveryAddress = useCallback(
    (text) => {
      const next = String(text || "");
      setBidDeliveryAddress(next);
      setBidDeliverySuggestError("");

      const currentLabel = String(bidDeliveryLocation?.label || "").trim();
      if (bidDeliveryLocation && next.trim() !== currentLabel) {
        setBidDeliveryLocation(null);
      }

      if (!next.trim()) {
        setBidDeliverySuggestions([]);
      }
    },
    [bidDeliveryLocation]
  );

  useEffect(() => {
    const q = String(bidDeliveryAddress || "").trim();

    if (suppressBidDeliverySuggestRef.current) {
      suppressBidDeliverySuggestRef.current = false;
      return;
    }

    if (q.length < ADDRESS_SUGGEST_MIN_QUERY) {
      setBidDeliverySuggestions([]);
      setBidDeliverySuggestLoading(false);
      setBidDeliverySuggestError("");
      return;
    }

    const reqId = bidDeliverySuggestReqRef.current + 1;
    bidDeliverySuggestReqRef.current = reqId;
    setBidDeliverySuggestLoading(true);
    setBidDeliverySuggestError("");

    const timer = setTimeout(async () => {
      try {
        const results = await searchAddressSuggestions(q, { limit: 6, preferDenmark: true });
        if (bidDeliverySuggestReqRef.current !== reqId) return;
        setBidDeliverySuggestions(results);
      } catch {
        if (bidDeliverySuggestReqRef.current !== reqId) return;
        setBidDeliverySuggestions([]);
        setBidDeliverySuggestError("Kunne ikke hente adresseforslag lige nu.");
      } finally {
        if (bidDeliverySuggestReqRef.current === reqId) {
          setBidDeliverySuggestLoading(false);
        }
      }
    }, ADDRESS_SUGGEST_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [bidDeliveryAddress]);

  const resolveBidDeliveryAddress = useCallback(
    async (inputAddress) => {
      const query = String(inputAddress || "").trim();
      if (!query) return null;

      const queryLower = query.toLowerCase();
      const exact = bidDeliverySuggestions.find((s) => {
        const label = String(s?.label || "").trim().toLowerCase();
        const short = String(s?.shortLabel || "").trim().toLowerCase();
        return label === queryLower || short === queryLower;
      });

      if (exact) {
        const lat = toFiniteOrNull(exact?.lat);
        const lng = toFiniteOrNull(exact?.lng);
        if (lat != null && lng != null) {
          return {
            lat,
            lng,
            label: String(exact?.label || query).trim() || query,
          };
        }
      }

      try {
        const top = await searchAddressSuggestions(query, { limit: 1, preferDenmark: true });
        const best = top?.[0] || null;
        const lat = toFiniteOrNull(best?.lat);
        const lng = toFiniteOrNull(best?.lng);
        if (lat != null && lng != null) {
          return {
            lat,
            lng,
            label: String(best?.label || query).trim() || query,
          };
        }
      } catch {
        // Fallback til expo geocode ved netværks-/API-fejl.
      }

      try {
        const results = await Location.geocodeAsync(query);
        if (!results?.length) return null;

        const lat = toFiniteOrNull(results[0]?.latitude);
        const lng = toFiniteOrNull(results[0]?.longitude);
        if (lat == null || lng == null) return null;

        return { lat, lng, label: query };
      } catch {
        return null;
      }
    },
    [bidDeliverySuggestions]
  );

  useEffect(() => {
    const next = normalizePickedLocation(pickedLocation);
    if (!next) return;
    suppressBidDeliverySuggestRef.current = true;
    setBidDeliveryAddress(next.label || "");
    setBidDeliveryLocation(next);
    setBidDeliverySuggestions([]);
    setBidDeliverySuggestError("");
    navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
  }, [pickedTs, pickedLocation, navigation]);

  useEffect(() => {
    if (!myBidRow?.id) return;
    const next = normalizePickedLocation({
      lat: myBidRow?.delivery_location_lat ?? myBidRow?.deliveryLocationLat ?? myBidRow?.delivery_location?.lat,
      lng: myBidRow?.delivery_location_lng ?? myBidRow?.deliveryLocationLng ?? myBidRow?.delivery_location?.lng,
      label: myBidRow?.delivery_location_label ?? myBidRow?.deliveryLocationLabel ?? myBidRow?.delivery_location?.label,
    });
    if (!next) return;
    setBidDeliveryLocation((prev) => prev ?? next);
    if (next.label) {
      suppressBidDeliverySuggestRef.current = true;
      setBidDeliveryAddress((prev) => prev || next.label);
    }
  }, [myBidRow?.id]);

  const priceLabel = useMemo(() => {
    const accepted = moneyOrNull(job?.accepted_price);
    if (accepted !== null) return DKK(accepted);
    return "—";
  }, [job]);

  const bidsWithMetrics = useMemo(() => {
    const jobLat = toNum(job?.locationParsed?.lat);
    const jobLng = toNum(job?.locationParsed?.lng);

    return (bids || []).map((bid) => {
      const providerLat = toNum(bid?.provider?.lat);
      const providerLng = toNum(bid?.provider?.lng);
      const bidDistanceRaw = haversineKm(providerLat, providerLng, jobLat, jobLng);
      const bidDistanceKm =
        bidDistanceRaw != null && bidDistanceRaw <= 500 && bidDistanceRaw > 0.05
          ? Number(bidDistanceRaw.toFixed(1))
          : null;

      const providerRatingRaw = toNum(bid?.provider?.avgRating ?? bid?.avg_rating);
      const providerRating = providerRatingRaw != null && providerRatingRaw > 0 ? providerRatingRaw : null;
      const providerReviewsRaw = toNum(bid?.provider?.reviewCount ?? bid?.rating_count);
      const providerReviews = providerReviewsRaw != null && providerReviewsRaw > 0 ? providerReviewsRaw : 0;

      return {
        ...bid,
        distance_km_from_job: bidDistanceKm,
        provider_rating_value: providerRating,
        provider_review_count_value: providerReviews,
      };
    });
  }, [bids, job?.locationParsed?.lat, job?.locationParsed?.lng]);

  // ✅ kan trække tilbage: kun mens job er åben og ingen er valgt + du har aktivt bud
  const canWithdrawMyBid = useMemo(() => {
    const isProvider = role === "provider";
    const isOpen = String(job?.status || "open").toLowerCase() === "open";
    const noAssignedProvider = !getProviderId(job);
    return Boolean(isProvider && isOpen && noAssignedProvider && myBidRow?.id);
  }, [role, job, myBidRow]);

  const ownerCancellationPreview = useMemo(() => getOwnerCancellationPreview(job || {}), [job]);
  const providerCancellationPreview = useMemo(() => getProviderCancellationPreview(job || {}), [job]);

  // Primary CTA (bonus: “Opdater bud” hvis du allerede har et aktivt bud)
  const primaryCta = useMemo(() => {
    const base = getPrimaryCta({
      P,
      saving,
      hasLocation: !!job?.locationParsed,
      role,
      bidsCount,
    });

    if (base?.action === "bid" && myBidRow?.id) {
      return { ...base, label: saving ? "Gemmer…" : "Opdater bud" };
    }
    return base;
  }, [P, saving, job?.locationParsed, role, bidsCount, myBidRow]);

  const onBack = useCallback(() => navigation.goBack(), [navigation]);

  const onOpenMedia = useCallback(
    ({ index, item, resolved }) => {
      if (!item?.uri) return;

      if (item.type === "video") {
        navigation.navigate("RequestVideoViewer", { uri: item.uri, title: "Video" });
        return;
      }

      const images = (resolved || [])
        .filter((x) => x?.type === "image" && x?.uri)
        .map((x) => ({ uri: x.uri }));

      if (!images.length) return;

      const startIndex = (resolved || [])
        .slice(0, index)
        .filter((x) => x?.type === "image" && x?.uri).length;

      navigation.navigate("RequestMediaViewer", { images, startIndex });
    },
    [navigation]
  );

  const openBidDeliveryMap = useCallback(() => {
    const start = bidDeliveryLocation
      ? {
          lat: bidDeliveryLocation.lat,
          lng: bidDeliveryLocation.lng,
          label: bidDeliveryLocation.label || "",
        }
      : undefined;

    navigation.navigate("MapPicker", {
      start,
      returnTo: route?.name,
      returnKey: route?.key,
    });
  }, [navigation, route?.name, route?.key, bidDeliveryLocation]);

  const useTypedBidDeliveryAddress = useCallback(async () => {
    const query = String(bidDeliveryAddress || "").trim();
    if (!query) {
      DinghyAlert.show("Adresse mangler", "Skriv en adresse eller vælg placeringen på kortet.", { type: "danger" });
      return;
    }

    setResolvingBidDeliveryAddress(true);
    try {
      const resolved = await resolveBidDeliveryAddress(query);
      if (!resolved || !applyBidDeliverySuggestion(resolved)) {
        DinghyAlert.confirm(
          "Kunne ikke finde adressen",
          "Kunne ikke finde adressen. Vælg placeringen på kortet i stedet.",
          { confirmLabel: "Vælg på kort", cancelLabel: "Ikke nu", onConfirm: openBidDeliveryMap }
        );
      }
    } finally {
      setResolvingBidDeliveryAddress(false);
    }
  }, [bidDeliveryAddress, resolveBidDeliveryAddress, applyBidDeliverySuggestion, openBidDeliveryMap]);

  // ✅ Byd: hvis du allerede har et aktivt bud -> opdater det
  const onBid = useCallback(async () => {
    if (!uid) return DinghyAlert.show("Ikke logget ind", "Log ind for at byde.", { type: "danger" });
    if (!job?.id) return;

    const mustPickDeliveryLocation = role === "provider" && ownerDeliversBoat;
    let deliveryLocationPayload = null;
    let deliveryDistanceKmPayload = null;

    if (mustPickDeliveryLocation) {
      let nextBidDeliveryLocation = bidDeliveryLocation;
      let toLat = toNum(nextBidDeliveryLocation?.lat);
      let toLng = toNum(nextBidDeliveryLocation?.lng);

      if ((toLat == null || toLng == null) && String(bidDeliveryAddress || "").trim()) {
        const resolved = await resolveBidDeliveryAddress(bidDeliveryAddress);
        if (resolved && applyBidDeliverySuggestion(resolved)) {
          nextBidDeliveryLocation = resolved;
          toLat = toNum(resolved.lat);
          toLng = toNum(resolved.lng);
        }
      }

      if (toLat == null || toLng == null) {
        DinghyAlert.confirm(
          "Vælg afleveringslokation",
          "Bådejeren afleverer båden i denne opgave. Vælg hvor båden skal afleveres, før du sender dit bud.",
          { confirmLabel: "Vælg på kort", cancelLabel: "Ikke nu", onConfirm: openBidDeliveryMap }
        );
        return;
      }

      const fromLat = toNum(job?.locationParsed?.lat);
      const fromLng = toNum(job?.locationParsed?.lng);
      const distanceKm = haversineKm(fromLat, fromLng, toLat, toLng);

      if (ownerDeliveryDistanceKm != null && distanceKm == null) {
        DinghyAlert.show("Kunne ikke validere afstand", "Vi kunne ikke beregne afstanden til afleveringsstedet. Vælg en lokation igen.", { type: "danger" });
        return;
      }

      if (ownerDeliveryDistanceKm != null && distanceKm != null && distanceKm > ownerDeliveryDistanceKm) {
        DinghyAlert.show(
          "Lokation er for langt væk",
          `Bådejeren afleverer max ${Math.round(
            ownerDeliveryDistanceKm
          )} km. Din valgte lokation er ca. ${distanceKm.toFixed(1)} km væk. Vælg en lokation tættere på.`,
          { type: "warning", onPress: openBidDeliveryMap }
        );
        return;
      }

      deliveryLocationPayload = {
        lat: toLat,
        lng: toLng,
        label: String(nextBidDeliveryLocation?.label || bidDeliveryAddress || "").trim(),
      };
      deliveryDistanceKmPayload = distanceKm;
    }

    setSaving(true);
    try {
      const bidPricing = {
        priceType,
        fixedPrice,
        hourlyRate,
        estimatedHours,
        transportCost,
        materialsCost,
      };

      if (myBidRow?.id) {
        await updateBid({
          bidId: myBidRow.id,
          uid,
          ...bidPricing,
          message,
          deliveryLocation: mustPickDeliveryLocation ? deliveryLocationPayload : null,
          deliveryDistanceKm: mustPickDeliveryLocation ? deliveryDistanceKmPayload : null,
        });
        navigation.setParams({ flash: "Bud opdateret" });
      } else {
        await placeBid({
          jobId: job.id,
          uid,
          ...bidPricing,
          message,
          deliveryLocation: mustPickDeliveryLocation ? deliveryLocationPayload : null,
          deliveryDistanceKm: mustPickDeliveryLocation ? deliveryDistanceKmPayload : null,
        });
        navigation.setParams({ flash: "Bud sendt" });
      }

      didInitBidFormRef.current = false;
      await reload();
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke afgive bud.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [
    uid,
    job,
    role,
    ownerDeliversBoat,
    ownerDeliveryDistanceKm,
    bidDeliveryLocation,
    bidDeliveryAddress,
    myBidRow,
    priceType,
    fixedPrice,
    hourlyRate,
    estimatedHours,
    transportCost,
    materialsCost,
    message,
    openBidDeliveryMap,
    resolveBidDeliveryAddress,
    applyBidDeliverySuggestion,
    reload,
    setSaving,
    navigation,
  ]);

  // ✅ Træk tilbage
  const onWithdrawMyBid = useCallback(() => {
    if (!uid || !job?.id || !myBidRow?.id) return;

    const status = String(job?.status || "open").toLowerCase();
    if (status !== "open" || getProviderId(job)) {
      return DinghyAlert.show("Kan ikke trækkes tilbage", "Dit bud kan kun trækkes tilbage mens opgaven er åben og ingen mekaniker er valgt.", { type: "danger" });
    }

    const prevPriceType = myBidRow?.price_type || "fixed";
    const prevFixedPrice = prevPriceType === "fixed" ? String(myBidRow?.price || "") : "";
    const prevHourlyRate = prevPriceType === "hourly" ? String(myBidRow?.hourly_rate || "") : "";
    const prevEstimatedHours = prevPriceType === "hourly" ? String(myBidRow?.estimated_hours || "") : "";
    const prevTransportCost = String(myBidRow?.transport_cost > 0 ? myBidRow.transport_cost : "");
    const prevMaterialsCost = String(myBidRow?.materials_cost > 0 ? myBidRow.materials_cost : "");
    const prevMessage = myBidRow?.message;

    const doWithdraw = async ({ editAfter = false } = {}) => {
      setSaving(true);
      try {
        await withdrawBid({ bidId: myBidRow.id, uid });
        await reload();

        navigation.setParams({
          flash: editAfter ? "Bud trukket tilbage – klar til nyt bud" : "Bud trukket tilbage",
        });

        if (editAfter) {
          setPriceType(prevPriceType);
          setFixedPrice(prevFixedPrice);
          setHourlyRate(prevHourlyRate);
          setEstimatedHours(prevEstimatedHours);
          setTransportCost(prevTransportCost);
          setMaterialsCost(prevMaterialsCost);
          setMessage(prevMessage != null ? String(prevMessage) : "");

          requestAnimationFrame(() => {
            scrollRef.current?.scrollTo({ y: 520, animated: true });
            setTimeout(() => priceRef.current?.focus?.(), 250);
          });
        }
      } catch (e) {
        DinghyAlert.show("Fejl", e?.message || "Kunne ikke trække bud tilbage.", { type: "danger" });
      } finally {
        setSaving(false);
      }
    };

    DinghyAlert.custom({
      title: "Træk bud tilbage?",
      message:
        "Dit bud bliver markeret som tilbagetrukket og kan ikke accepteres. Bådejeren får besked, og du kan altid afgive et nyt bud bagefter.",
      actions: [
        { label: "Fortryd", style: "cancel", onPress: () => {} },
        { label: "Træk tilbage", style: "destructive", onPress: () => doWithdraw({ editAfter: false }) },
        { label: "Træk tilbage & redigér", onPress: () => doWithdraw({ editAfter: true }) },
      ],
    });
  }, [uid, job, myBidRow, reload, setSaving, navigation]);

  const onStart = useCallback(async () => {
    if (!uid || !jobId) return;

    setSaving(true);
    try {
      await updateJobStatus({ jobId, uid, status: "in_progress" });
      await reload();
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke starte opgaven.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [uid, jobId, reload, setSaving]);

  const onComplete = useCallback(() => {
    if (!uid || !jobId) return;
    const ok = navigateInChain("FinishJob", { jobId });
    if (!ok) {
      DinghyAlert.show("Fejl", "Kunne ikke åbne afslutningsflowet. Prøv at åbne opgaven igen.", { type: "danger" });
    }
  }, [uid, jobId, navigateInChain]);

  const onCancelProvider = useCallback(() => {
    if (!uid || !jobId) return;

    if (!P.canCancelAsProvider) {
      DinghyAlert.show("Kan ikke annulleres", P.cancelBlockedReason, { type: "warning" });
      return;
    }

    const preview = providerCancellationPreview;
    const message = preview.requiresReview
      ? "Opgaven bliver annulleret, og Dinghy markerer sagen til manuel gennemgang. Bådejeren bliver ikke opkrævet."
      : "Opgaven bliver annulleret. Bådejeren bliver ikke opkrævet, og annulleringen registreres som en konsekvens på din profil.";

    DinghyAlert.confirm("Annullér opgaven?", message, {
      danger: true,
      confirmLabel: "Annullér",
      onConfirm: async () => {
        setSaving(true);
        try {
          await cancelAssignedJob({ jobId: job?.id ?? jobId, providerId: uid });
          navigation.setParams({
            flash: preview.requiresReview
              ? "Opgave annulleret – manuel gennemgang registreret"
              : "Opgave annulleret",
          });
          await reload();
        } catch (e) {
          DinghyAlert.show("Fejl", e?.message || "Kunne ikke annullere opgaven.", { type: "danger" });
        } finally {
          setSaving(false);
        }
      },
    });
  }, [uid, jobId, reload, setSaving, job, P, navigation, providerCancellationPreview]);

  const onCancelOwner = useCallback(() => {
    if (!uid || !jobId || role !== "owner") return;

    if (!P.canCancelRequestAsOwner) {
      DinghyAlert.show("Kan ikke annulleres", P.cancelBlockedReason || "Opgaven kan ikke annulleres her.", {
        type: "warning",
      });
      return;
    }

    const preview = ownerCancellationPreview;
    const feeLine =
      preview.feeMinor > 0
        ? `Annulleringen registrerer et Dinghy-gebyr på ${formatMinorDkk(preview.feeMinor)}.`
        : "Annulleringen registreres hos Dinghy.";
    const reviewLine = preview.requiresReview
      ? "Sagen kræver manuel behandling, fordi opgaven er nået langt i forløbet."
      : "Sagen markeres til manuel betalingsopfølgning.";

    DinghyAlert.confirm("Annullér opgaven?", `${feeLine} ${reviewLine}`, {
      danger: true,
      confirmLabel: "Annullér opgave",
      onConfirm: async () => {
        setSaving(true);
        try {
          await cancelConfirmedRequestAsOwner({ jobId: job?.id ?? jobId, ownerId: uid });
          navigation.setParams({
            flash: preview.requiresReview
              ? "Opgave annulleret – Dinghy gennemgår sagen"
              : "Opgave annulleret",
          });
          await reload();
        } catch (e) {
          DinghyAlert.show("Fejl", e?.message || "Kunne ikke annullere opgaven.", { type: "danger" });
        } finally {
          setSaving(false);
        }
      },
    });
  }, [uid, jobId, role, P, ownerCancellationPreview, setSaving, job, navigation, reload]);

  const onDeleteRequest = useCallback(() => {
    if (!jobId || role !== "owner") return;

    if (!P.canDeleteRequest) {
      DinghyAlert.show("Kan ikke slettes", "Opgaven kan ikke længere slettes frit.", { type: "warning" });
      return;
    }

    DinghyAlert.confirm("Slet opgave?", "Opgaven fjernes fra din oversigt.", {
      danger: true,
      confirmLabel: "Slet",
      onConfirm: async () => {
        setSaving(true);
        try {
          await softDeleteServiceRequest(jobId);
          navigation.goBack();
        } catch (e) {
          DinghyAlert.show("Fejl", e?.message || "Kunne ikke slette opgaven.", { type: "danger" });
        } finally {
          setSaving(false);
        }
      },
    });
  }, [jobId, role, navigation, setSaving, P]);

  const openRoute = useCallback(async () => {
    const loc = job?.locationParsed;
    if (!loc) return DinghyAlert.show("Ingen lokation", "Denne opgave har ingen lokation.", { type: "info" });

    const ok = await openMapsRoute(loc);
    if (!ok) DinghyAlert.show("Kunne ikke åbne Maps", "Prøv igen eller opdater din enhed.", { type: "danger" });
  }, [job]);

  const openStatus = useCallback(() => {
    if (!jobId) return;
    const ok = navigateInChain("JobStatus", { jobId, viewAs: role });
    if (!ok) {
      DinghyAlert.show("Fejl", "Kunne ikke åbne status lige nu.", { type: "danger" });
    }
  }, [jobId, role, navigateInChain]);


  const openChat = useCallback(() => {
    const ownerId = job?.owner_id ?? null;
    const providerId = getProviderId(job);

    if (!ownerId || !providerId) {
      return DinghyAlert.show("Chat ikke tilgængelig", "Chatten bliver tilgængelig når opgaven er tildelt.", { type: "info" });
    }

    const otherName = role === "owner" ? "Mekaniker" : "Bådejer";

    navigation.navigate("Chat", {
      jobId: job.id,
      ownerId,
      providerId,
      otherName,
    });
  }, [navigation, job, role]);

  const onOpenBoat = useCallback(() => {
    const boatId = boat?.id ?? jobRaw?.boat_id ?? job?.boat_id ?? jobRaw?.boat?.id ?? null;

    if (!boatId) {
      DinghyAlert.show("Ingen båd", "Denne opgave er ikke knyttet til en båd.", { type: "info" });
      return;
    }

    navigation.navigate("BoatDetails", { boatId });
  }, [navigation, boat?.id, jobRaw?.boat_id, job?.boat_id, jobRaw?.boat?.id]);

  // scroll-to-bids bridge (fra view)
  const scrollToBidsRef = useRef(null);

const onPrimaryPress = useCallback(() => {
  if (primaryCta.action === "bid") {
    navigation.navigate("PlaceBid", {
      jobId: job?.id,
      bidId: myBidRow?.id ?? null,
      uid,
      jobTitle: title,
      transportMode: job?.transport_mode ?? job?.transportMode ?? null,
      deadlineLabel: job?.deadlineLabel ?? null,
      locationLabel,
      ownerDeliversBoat,
      ownerDeliveryDistanceKm: ownerDeliveryDistanceKm ?? null,
      jobLat: toNum(job?.locationParsed?.lat) ?? null,
      jobLng: toNum(job?.locationParsed?.lng) ?? null,
      initialPriceType: priceType,
      initialFixedPrice: fixedPrice,
      initialHourlyRate: hourlyRate,
      initialEstimatedHours: estimatedHours,
      initialTransportCost: transportCost,
      initialMaterialsCost: materialsCost,
      initialMessage: message,
      initialDeliveryAddress: bidDeliveryAddress,
      initialDeliveryLat: bidDeliveryLocation?.lat ?? null,
      initialDeliveryLng: bidDeliveryLocation?.lng ?? null,
      initialDeliveryLabel: bidDeliveryLocation?.label ?? null,
    });
    return;
  }

  if (primaryCta.action === "scroll_bids") {
    scrollToBidsRef.current?.();
    return;
  }

  if (primaryCta.action === "start") return onStart();
  if (primaryCta.action === "complete") return onComplete();
  if (primaryCta.action === "chat") return openChat();
  if (primaryCta.action === "status") return openStatus(); // ✅ NYT
  if (primaryCta.action === "route") return openRoute();

  return onBack();
}, [
  primaryCta, navigation, job, myBidRow, uid, title, locationLabel,
  ownerDeliversBoat, ownerDeliveryDistanceKm,
  priceType, fixedPrice, hourlyRate, estimatedHours, transportCost, materialsCost, message,
  bidDeliveryAddress, bidDeliveryLocation,
  onStart, onComplete, openChat, openStatus, openRoute, onBack,
]);


  const toggleDesc = useCallback(() => setDescExpanded((v) => !v), []);

  const onPressBid = useCallback(
    (bid) => {
      if (!bid?.id) return;
      navigation.navigate("BidDetail", { jobId, bidId: bid.id });
    },
    [navigation, jobId]
  );

  // ✅ NY: redigér opgave (kun owner + open + ikke tildelt -> styres af P.canEditRequest)
  const onEditRequest = useCallback(() => {
    if (!jobId) return;
    navigation.navigate(isWinterStorageRequest(job) ? "WinterStorageRequest" : "EditRequest", {
      jobId,
    });
  }, [job, navigation, jobId]);

  const onProposeTime = useCallback(async (time, proposedBy) => {
    const requestId = job?.id ?? jobId;
    if (!requestId) return;

    setSaving(true);
    try {
      await proposeTime(requestId, time, proposedBy);
      await Promise.all([reload({ silent: true }), invalidateRequestQueries()]);
      showFlashMessage("Tidspunkt foreslået");
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke foreslå tidspunktet.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [job?.id, jobId, reload, invalidateRequestQueries, setSaving, showFlashMessage]);

  const onConfirmTime = useCallback(async () => {
    const requestId = job?.id ?? jobId;
    if (!requestId) return;

    setSaving(true);
    try {
      await confirmTime(requestId);
      captureAppointmentConfirmed({ job_id: requestId });
      await Promise.all([reload({ silent: true }), invalidateRequestQueries()]);
      showFlashMessage("Tidspunkt bekræftet");
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke bekræfte tidspunktet.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [job?.id, jobId, reload, invalidateRequestQueries, setSaving, showFlashMessage]);

  const onReproposeTime = useCallback(async (time, proposedBy) => {
    const requestId = job?.id ?? jobId;
    if (!requestId) return;

    setSaving(true);
    try {
      await reproposeTime(requestId, time, proposedBy);
      await Promise.all([reload({ silent: true }), invalidateRequestQueries()]);
      showFlashMessage("Nyt tidspunkt sendt");
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke sende et nyt tidspunkt.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [job?.id, jobId, reload, invalidateRequestQueries, setSaving, showFlashMessage]);

  const onFlowStepUpdate = useCallback(async (requestId, targetStep) => {
    if (!requestId || !targetStep) return;
    const { error } = await supabase
      .from("service_requests")
      .update({ flow_step: targetStep })
      .eq("id", requestId);
    if (error) throw error;
    await Promise.all([reload({ silent: true }), invalidateRequestQueries()]);
    showFlashMessage("Status opdateret");
  }, [reload, invalidateRequestQueries, showFlashMessage]);

  const onPayNow = useCallback(() => {
    const providerId = job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;
    const ownerId = job?.owner_id ?? null;
    if (!job?.id || !providerId || !ownerId) return;
    navigateInChain("OwnerCheckout", {
      jobId: job.id,
      providerId,
      ownerId,
      amount: Number(job?.accepted_price ?? job?.acceptedPrice ?? 0) || undefined,
    });
  }, [job, navigateInChain]);

  return (
    <JobDetailView
      loading={loading}
      job={job}
      boat={boat}
      title={title}
      createdLabel={createdLabel}
      locationLabel={locationLabel}
      priceLabel={priceLabel}
      deadlineLabel={job?.deadlineLabel}
      role={role}
      ownerDeliversBoat={ownerDeliversBoat}
      ownerDeliveryDistanceKm={ownerDeliveryDistanceKm}
      bidDeliveryLocation={bidDeliveryLocation}
      bidDeliveryAddress={bidDeliveryAddress}
      bidDeliverySuggestions={bidDeliverySuggestions}
      bidDeliverySuggestLoading={bidDeliverySuggestLoading}
      bidDeliverySuggestError={bidDeliverySuggestError}
      resolvingBidDeliveryAddress={resolvingBidDeliveryAddress}
      P={P}
      saving={saving}
      priceType={priceType}
      fixedPrice={fixedPrice}
      hourlyRate={hourlyRate}
      estimatedHours={estimatedHours}
      transportCost={transportCost}
      materialsCost={materialsCost}
      message={message}
      descExpanded={descExpanded}
      scrollRef={scrollRef}
      priceRef={priceRef}
      setPriceType={setPriceType}
      setFixedPrice={setFixedPrice}
      setHourlyRate={setHourlyRate}
      setEstimatedHours={setEstimatedHours}
      setTransportCost={setTransportCost}
      setMaterialsCost={setMaterialsCost}
      setMessage={setMessage}
      toggleDesc={toggleDesc}
      onBack={onBack}
      onOpenMedia={onOpenMedia}
      onOpenStatus={openStatus}
      openRoute={openRoute}
      openChat={openChat}
      onOpenBoat={onOpenBoat}
      onCancelProvider={role === "provider" ? onCancelProvider : null}
      onCancelOwner={role === "owner" ? onCancelOwner : null}
      onDeleteRequest={onDeleteRequest}
      onPrimaryPress={onPrimaryPress}
      primaryCta={primaryCta}
      myBid={myBidRow ? DKK(myBidRow.price) : null}
      myBidData={myBidRow ?? null}
      bids={bidsWithMetrics}
      bidSortMode={bidSortMode}
      onChangeBidSort={setBidSortMode}
      onPressBid={onPressBid}
      registerScrollToBids={(fn) => (scrollToBidsRef.current = fn)}
      autoFocusSection={focus}
      flash={flash}
      canDeleteIcon={P.canDeleteRequest}
      canCancelRequest={P.canCancelRequestAsOwner || P.canCancelAsProvider}
      cancelActionLabel={role === "owner" ? "Annullér opgave" : "Annullér opgave"}
      canEditIcon={P.canEditRequest}
      onEditRequest={onEditRequest}
      canWithdrawMyBid={canWithdrawMyBid}
      onWithdrawMyBid={onWithdrawMyBid}
      onChangeBidDeliveryAddress={onChangeBidDeliveryAddress}
      onSelectBidDeliverySuggestion={applyBidDeliverySuggestion}
      onUseBidDeliveryAddress={useTypedBidDeliveryAddress}
      onOpenBidDeliveryMap={openBidDeliveryMap}
      flowStep={job?.flow_step ?? null}
      transportMode={job?.transport_mode ?? null}
      isOwner={role === "owner"}
      onFlowStepUpdate={onFlowStepUpdate}
      proposedTime={job?.proposedTime ?? job?.proposed_time ?? null}
      proposedBy={job?.proposedBy ?? job?.proposed_by ?? null}
      confirmedTime={job?.confirmedTime ?? job?.confirmed_time ?? null}
      deadlineAt={job?.deadline_at ?? null}
      onProposeTime={onProposeTime}
      onConfirmTime={onConfirmTime}
      onReproposeTime={onReproposeTime}
      onPayNow={onPayNow}
      acceptedPrice={job?.accepted_price ?? job?.acceptedPrice ?? null}
    />
  );
}
