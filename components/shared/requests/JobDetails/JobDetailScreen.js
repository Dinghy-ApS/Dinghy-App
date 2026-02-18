// components/shared/requests/JobDetails/JobDetailScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";

import JobDetailView from "./JobDetailView";
import useJobDetailData from "./useJobDetailData";
import { computeViewerRole, derivePermissions, getPrimaryCta, getProviderId } from "./jobDetail.utils";
import {
  computeMechanicRecommendation,
  getPriceBenchmark,
} from "../../../../services/recommendationService";

import {
  DKK,
  formatDateTimeDa,
  normalizeServiceRequest,
  openMapsRoute,
  placeBid,
  updateBid, // ✅ NY
  withdrawBid, // ✅ NY
  updateJobStatus,
  cancelAssignedJob,
  moneyOrNull,
  softDeleteServiceRequest,
} from "../../../../services/requestsService";

const DEFAULT_WEIGHTS = { rating: 50, price: 30, distance: 20 };

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function getDaysSince(iso) {
  if (!iso) return null;
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, (Date.now() - ts) / (1000 * 60 * 60 * 24));
}

function toRegion(value) {
  const label = String(value || "").trim();
  if (!label) return "";
  const parts = label
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts[parts.length - 1] || label;
}

function haversineKm(aLat, aLng, bLat, bLng) {
  const lat1 = toNum(aLat);
  const lon1 = toNum(aLng);
  const lat2 = toNum(bLat);
  const lon2 = toNum(bLng);
  if ([lat1, lon1, lat2, lon2].some((v) => v == null)) return null;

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

export default function JobDetailScreen() {
  const route = useRoute();
  const navigation = useNavigation();

  const jobId = route?.params?.jobId;
  const navViewAs = route?.params?.viewAs;
  const focus = route?.params?.focus; // "bids"
  const flashParam = route?.params?.flash;

  const scrollRef = useRef(null);
  const priceRef = useRef(null);

  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [descExpanded, setDescExpanded] = useState(false);

  const [flash, setFlash] = useState("");
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [weightPreset, setWeightPreset] = useState("balanced");
  const [benchmark, setBenchmark] = useState({ median: null, p75: null, sampleSize: 0, scope: "global" });
  const [reasonModalBidId, setReasonModalBidId] = useState(null);
  const [bidDeliveryLocation, setBidDeliveryLocation] = useState(null);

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

  useEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  // flash banner (from params)
  useEffect(() => {
    if (!flashParam) return;

    setFlash(String(flashParam));
    const t = setTimeout(() => setFlash(""), 6000);

    // clear param
    navigation.setParams({ flash: undefined });

    return () => clearTimeout(t);
  }, [flashParam, navigation]);

  const { uid, catalogMap, jobRaw, boat, bids, reviewed, loading, saving, setSaving, reload } =
    useJobDetailData(jobId);

  const job = useMemo(() => normalizeServiceRequest(jobRaw, catalogMap), [jobRaw, catalogMap]);
  const createdLabel = useMemo(() => formatDateTimeDa(jobRaw?.created_at), [jobRaw]);

  useEffect(() => {
    setBidDeliveryLocation(null);
  }, [job?.id]);

  const inferredRole = useMemo(() => computeViewerRole(job, uid), [job, uid]);
  const role = useMemo(
    () => navViewAs || (inferredRole === "otherProvider" ? "provider" : inferredRole),
    [navViewAs, inferredRole]
  );

  const P = useMemo(() => derivePermissions(job, role, uid, { reviewedFlag: reviewed }), [job, role, uid, reviewed]);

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

  useEffect(() => {
    const next = normalizePickedLocation(pickedLocation);
    if (!next) return;
    setBidDeliveryLocation(next);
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
  }, [myBidRow?.id]);

  const priceLabel = useMemo(() => {
    const accepted = moneyOrNull(job?.accepted_price);
    const budget = moneyOrNull(job?.budget);
    if (accepted !== null) return DKK(accepted);
    if (budget !== null) return DKK(budget);
    return "—";
  }, [job]);

  const activeBids = useMemo(
    () => (bids || []).filter((b) => String(b.status || "active") === "active"),
    [bids]
  );
  const benchmarkRegion = useMemo(() => toRegion(locationLabel), [locationLabel]);
  const benchmarkCategory = useMemo(() => {
    const raw = String(job?.service_type || job?.service_name || "").trim();
    return raw || "general";
  }, [job?.service_type, job?.service_name]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const next = await getPriceBenchmark(benchmarkCategory, benchmarkRegion);
        if (!alive) return;
        setBenchmark(next || { median: null, p75: null, sampleSize: 0, scope: "global" });
      } catch {
        if (!alive) return;
        setBenchmark({ median: null, p75: null, sampleSize: 0, scope: "global" });
      }
    })();
    return () => {
      alive = false;
    };
  }, [benchmarkCategory, benchmarkRegion]);

  const maxDistanceKm = useMemo(() => {
    const val =
      toNum(job?.payload?.distance_km) ??
      toNum(job?.payload?.max_distance_km) ??
      toNum(job?.owner_preferences?.distance_km);
    return val != null && val > 0 ? val : 30;
  }, [job?.payload?.distance_km, job?.payload?.max_distance_km, job?.owner_preferences?.distance_km]);

  const recommendations = useMemo(() => {
    const jobLat = toNum(job?.locationParsed?.lat);
    const jobLng = toNum(job?.locationParsed?.lng);

    return activeBids.map((bid) => {
      const providerLat = toNum(bid?.provider?.lat);
      const providerLng = toNum(bid?.provider?.lng);
      const bidDistance =
        toNum(bid?.distance_km) ??
        toNum(bid?.distanceKm) ??
        haversineKm(providerLat, providerLng, jobLat, jobLng);

      const rec = computeMechanicRecommendation(
        {
          ...bid,
          distanceKm: bidDistance,
          relevantCompletedJobs:
            toNum(bid?.provider?.completedJobs) ??
            toNum(bid?.provider?.completed_jobs) ??
            toNum(bid?.provider?.reviewCount) ??
            0,
          responseHours:
            toNum(bid?.provider?.responseHours) ??
            toNum(bid?.provider?.response_hours) ??
            null,
          provider: {
            ...bid?.provider,
            lastActiveDays: getDaysSince(bid?.provider?.lastActiveAt || bid?.provider?.updated_at),
            acceptRate:
              toNum(bid?.provider?.acceptRate) ??
              toNum(bid?.provider?.accept_rate) ??
              null,
          },
        },
        {
          weights,
          benchmark,
          maxDistanceKm,
          globalRatingMean: 4.2,
        }
      );

      return {
        bidId: String(bid.id),
        score: rec.score,
        explanation: rec,
      };
    });
  }, [activeBids, benchmark, job?.locationParsed?.lat, job?.locationParsed?.lng, maxDistanceKm, weights]);

  const rankedRecommendations = useMemo(() => {
    const dominant =
      weights.rating >= weights.price && weights.rating >= weights.distance
        ? "rating"
        : weights.price >= weights.distance
        ? "price"
        : "distance";

    const arr = [...recommendations];
    arr.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aBreak = a?.explanation?.breakdown || {};
      const bBreak = b?.explanation?.breakdown || {};

      const aDominant =
        dominant === "rating"
          ? Number(aBreak.ratingPoints || 0)
          : dominant === "price"
          ? Number(aBreak.pricePoints || 0)
          : Number(aBreak.distancePoints || 0);
      const bDominant =
        dominant === "rating"
          ? Number(bBreak.ratingPoints || 0)
          : dominant === "price"
          ? Number(bBreak.pricePoints || 0)
          : Number(bBreak.distancePoints || 0);
      if (bDominant !== aDominant) return bDominant - aDominant;

      const aTie = Number(aBreak.tieBreakerPoints || 0);
      const bTie = Number(bBreak.tieBreakerPoints || 0);
      if (bTie !== aTie) return bTie - aTie;

      return String(a.bidId).localeCompare(String(b.bidId));
    });
    return arr;
  }, [recommendations, weights.distance, weights.price, weights.rating]);

  const recommendationByBidId = useMemo(() => {
    const out = {};
    for (const item of rankedRecommendations) out[item.bidId] = item.explanation;
    return out;
  }, [rankedRecommendations]);

  const recommendationRankByBidId = useMemo(() => {
    const out = {};
    rankedRecommendations.forEach((item, idx) => {
      out[item.bidId] = idx + 1;
    });
    return out;
  }, [rankedRecommendations]);

  const recommendedId = rankedRecommendations[0]?.bidId || null;
  const ai = useMemo(() => {
    if (!recommendedId) return null;
    return recommendationByBidId[recommendedId] || null;
  }, [recommendedId, recommendationByBidId]);

  // ✅ kan trække tilbage: kun mens job er åben og ingen er valgt + du har aktivt bud
  const canWithdrawMyBid = useMemo(() => {
    const isProvider = role === "provider";
    const isOpen = String(job?.status || "open").toLowerCase() === "open";
    const noAssignedProvider = !getProviderId(job);
    return Boolean(isProvider && isOpen && noAssignedProvider && myBidRow?.id);
  }, [role, job, myBidRow]);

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

  // ✅ Byd: hvis du allerede har et aktivt bud -> opdater det
  const onBid = useCallback(async () => {
    if (!uid) return Alert.alert("Ikke logget ind", "Log ind for at byde.");
    if (!job?.id) return;

    const mustPickDeliveryLocation = role === "provider" && ownerDeliversBoat;
    let deliveryLocationPayload = null;
    let deliveryDistanceKmPayload = null;

    if (mustPickDeliveryLocation) {
      const toLat = toNum(bidDeliveryLocation?.lat);
      const toLng = toNum(bidDeliveryLocation?.lng);
      if (toLat == null || toLng == null) {
        Alert.alert(
          "Vælg afleveringslokation",
          "Bådejeren afleverer båden i denne opgave. Vælg hvor båden skal afleveres, før du sender dit bud.",
          [
            { text: "Ikke nu", style: "cancel" },
            { text: "Vælg på kort", onPress: openBidDeliveryMap },
          ]
        );
        return;
      }

      const fromLat = toNum(job?.locationParsed?.lat);
      const fromLng = toNum(job?.locationParsed?.lng);
      const distanceKm = haversineKm(fromLat, fromLng, toLat, toLng);

      if (ownerDeliveryDistanceKm != null && distanceKm == null) {
        Alert.alert(
          "Kunne ikke validere afstand",
          "Vi kunne ikke beregne afstanden til afleveringsstedet. Vælg en lokation igen."
        );
        return;
      }

      if (ownerDeliveryDistanceKm != null && distanceKm != null && distanceKm > ownerDeliveryDistanceKm) {
        Alert.alert(
          "Lokation er for langt væk",
          `Bådejeren afleverer max ${Math.round(
            ownerDeliveryDistanceKm
          )} km. Din valgte lokation er ca. ${distanceKm.toFixed(1)} km væk. Vælg en lokation tættere på.`,
          [{ text: "Vælg ny lokation", onPress: openBidDeliveryMap }]
        );
        return;
      }

      deliveryLocationPayload = {
        lat: toLat,
        lng: toLng,
        label: String(bidDeliveryLocation?.label || "").trim(),
      };
      deliveryDistanceKmPayload = distanceKm;
    }

    setSaving(true);
    try {
      if (myBidRow?.id) {
        await updateBid({
          bidId: myBidRow.id,
          uid,
          price,
          message,
          deliveryLocation: mustPickDeliveryLocation ? deliveryLocationPayload : null,
          deliveryDistanceKm: mustPickDeliveryLocation ? deliveryDistanceKmPayload : null,
        });
        navigation.setParams({ flash: "Bud opdateret" });
      } else {
        await placeBid({
          jobId: job.id,
          uid,
          price,
          message,
          deliveryLocation: mustPickDeliveryLocation ? deliveryLocationPayload : null,
          deliveryDistanceKm: mustPickDeliveryLocation ? deliveryDistanceKmPayload : null,
        });
        navigation.setParams({ flash: "Bud sendt" });
      }

      setPrice("");
      setMessage("");
      await reload();
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke afgive bud.");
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
    myBidRow,
    price,
    message,
    openBidDeliveryMap,
    reload,
    setSaving,
    navigation,
  ]);

  // ✅ Træk tilbage
  const onWithdrawMyBid = useCallback(() => {
    if (!uid || !job?.id || !myBidRow?.id) return;

    const status = String(job?.status || "open").toLowerCase();
    if (status !== "open" || getProviderId(job)) {
      return Alert.alert(
        "Kan ikke trækkes tilbage",
        "Dit bud kan kun trækkes tilbage mens opgaven er åben og ingen mekaniker er valgt."
      );
    }

    const prevPrice = myBidRow?.price;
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
          setPrice(prevPrice != null ? String(prevPrice) : "");
          setMessage(prevMessage != null ? String(prevMessage) : "");

          requestAnimationFrame(() => {
            scrollRef.current?.scrollTo({ y: 520, animated: true });
            setTimeout(() => priceRef.current?.focus?.(), 250);
          });
        }
      } catch (e) {
        Alert.alert("Fejl", e?.message || "Kunne ikke trække bud tilbage.");
      } finally {
        setSaving(false);
      }
    };

    Alert.alert(
      "Træk bud tilbage?",
      "Dit bud bliver markeret som tilbagetrukket og kan ikke accepteres. Du kan altid afgive et nyt bud bagefter.",
      [
        { text: "Fortryd", style: "cancel" },
        { text: "Træk tilbage", style: "destructive", onPress: () => doWithdraw({ editAfter: false }) },
        { text: "Træk tilbage & redigér", onPress: () => doWithdraw({ editAfter: true }) },
      ]
    );
  }, [uid, job, myBidRow, reload, setSaving, navigation]);

  const onStart = useCallback(async () => {
    if (!uid || !jobId) return;

    setSaving(true);
    try {
      await updateJobStatus({ jobId, uid, status: "in_progress" });
      await reload();
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke starte jobbet.");
    } finally {
      setSaving(false);
    }
  }, [uid, jobId, reload, setSaving]);

  const onComplete = useCallback(() => {
    if (!uid || !jobId) return;
    const ok = navigateInChain("FinishJob", { jobId });
    if (!ok) {
      Alert.alert("Fejl", "Kunne ikke åbne afslutningsflowet. Prøv at åbne opgaven igen.");
    }
  }, [uid, jobId, navigateInChain]);

  const onCancelProvider = useCallback(() => {
    if (!uid || !jobId) return;

    Alert.alert("Annullér jobbet?", "Det vil frigive opgaven igen til andre mekanikere.", [
      { text: "Fortryd", style: "cancel" },
      {
        text: "Annullér",
        style: "destructive",
        onPress: async () => {
          setSaving(true);
          try {
            await cancelAssignedJob({ jobId: job?.id ?? jobId, providerId: uid });
            await reload();
          } catch (e) {
            Alert.alert("Fejl", e?.message || "Kunne ikke annullere jobbet.");
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  }, [uid, jobId, reload, setSaving, job]);

  const onDeleteRequest = useCallback(() => {
    if (!jobId || role !== "owner") return;

    Alert.alert("Slet opgave?", "Opgaven fjernes fra din oversigt.", [
      { text: "Fortryd", style: "cancel" },
      {
        text: "Slet",
        style: "destructive",
        onPress: async () => {
          setSaving(true);
          try {
            await softDeleteServiceRequest(jobId);
            navigation.goBack();
          } catch (e) {
            Alert.alert("Fejl", e?.message || "Kunne ikke slette opgaven.");
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  }, [jobId, role, navigation, setSaving]);

  const openRoute = useCallback(async () => {
    const loc = job?.locationParsed;
    if (!loc) return Alert.alert("Ingen lokation", "Denne opgave har ingen lokation.");

    const ok = await openMapsRoute(loc);
    if (!ok) Alert.alert("Kunne ikke åbne Maps", "Prøv igen eller opdater din enhed.");
  }, [job]);

  const openStatus = useCallback(() => {
    if (!jobId) return;
    const ok = navigateInChain("JobStatus", { jobId, viewAs: role });
    if (!ok) {
      Alert.alert("Fejl", "Kunne ikke åbne status lige nu.");
    }
  }, [jobId, role, navigateInChain]);


  const openChat = useCallback(() => {
    const ownerId = job?.owner_id ?? null;
    const providerId = getProviderId(job);

    if (!ownerId || !providerId) {
      return Alert.alert("Chat ikke tilgængelig", "Chatten bliver tilgængelig når opgaven er tildelt.");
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
      Alert.alert("Ingen båd", "Denne opgave er ikke knyttet til en båd.");
      return;
    }

    navigation.navigate("BoatDetails", { boatId });
  }, [navigation, boat?.id, jobRaw?.boat_id, job?.boat_id, jobRaw?.boat?.id]);

  // scroll-to-bids bridge (fra view)
  const scrollToBidsRef = useRef(null);

const onPrimaryPress = useCallback(() => {
  if (primaryCta.action === "bid") {
    if (!String(price || "").trim()) {
      scrollRef.current?.scrollTo({ y: 520, animated: true });
      setTimeout(() => priceRef.current?.focus?.(), 250);
      return;
    }
    onBid();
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
}, [primaryCta, price, onBid, onStart, onComplete, openChat, openStatus, openRoute, onBack]);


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
    navigation.navigate("EditRequest", { jobId });
  }, [navigation, jobId]);

  useEffect(() => {
    if (!reasonModalBidId) return;
    if (!recommendationByBidId[String(reasonModalBidId)]) setReasonModalBidId(null);
  }, [reasonModalBidId, recommendationByBidId]);

  const onOpenReason = useCallback((bidId) => {
    if (!bidId) return;
    setReasonModalBidId(String(bidId));
  }, []);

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
      P={P}
      saving={saving}
      price={price}
      message={message}
      descExpanded={descExpanded}
      scrollRef={scrollRef}
      priceRef={priceRef}
      setPrice={setPrice}
      setMessage={setMessage}
      toggleDesc={toggleDesc}
      onBack={onBack}
      onOpenMedia={onOpenMedia}
      onOpenStatus={openStatus}
      openRoute={openRoute}
      openChat={openChat}
      onOpenBoat={onOpenBoat}
      onCancelProvider={onCancelProvider}
      onDeleteRequest={onDeleteRequest}
      onPrimaryPress={onPrimaryPress}
      primaryCta={primaryCta}
      myBid={myBidRow ? DKK(myBidRow.price) : null}
      bids={bids}
      ai={ai}
      recommendedId={recommendedId}
      recommendationByBidId={recommendationByBidId}
      recommendationRankByBidId={recommendationRankByBidId}
      recommendationCount={rankedRecommendations.length}
      reasonModalBidId={reasonModalBidId}
      onOpenReason={onOpenReason}
      onCloseReason={() => setReasonModalBidId(null)}
      weights={weights}
      setWeights={setWeights}
      weightPreset={weightPreset}
      setWeightPreset={setWeightPreset}
      onPressBid={onPressBid}
      registerScrollToBids={(fn) => (scrollToBidsRef.current = fn)}
      autoFocusSection={focus}
      flash={flash}
      canDeleteIcon={P.canDeleteRequest}
      canEditIcon={P.canEditRequest}
      onEditRequest={onEditRequest}
      canWithdrawMyBid={canWithdrawMyBid}
      onWithdrawMyBid={onWithdrawMyBid}
      onOpenBidDeliveryMap={openBidDeliveryMap}
    />
  );
}
