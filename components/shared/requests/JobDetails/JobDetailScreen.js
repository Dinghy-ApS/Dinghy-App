// components/shared/requests/JobDetails/JobDetailScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";

import JobDetailView from "./JobDetailView";
import useJobDetailData from "./useJobDetailData";
import { computeViewerRole, derivePermissions, getPrimaryCta, getProviderId } from "./jobDetail.utils";

import { recommendBid } from "../../../../utils/recommendation/recommendation";

import {
  DKK,
  formatDateTimeDa,
  normalizeServiceRequest,
  openMapsRoute,
  placeBid,
  updateJobStatus,
  cancelAssignedJob,
  moneyOrNull,
  softDeleteServiceRequest,
} from "../../../../services/requestsService";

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

  useEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  // flash banner (from BidDetail)
  useEffect(() => {
    if (!flashParam) return;
    setFlash(String(flashParam));
    const t = setTimeout(() => setFlash(""), 6000);

    // clear param
    navigation.setParams({ flash: undefined });

    return () => clearTimeout(t);
  }, [flashParam, navigation]);

  const { uid, catalogMap, jobRaw, boat, bids, loading, saving, setSaving, reload } =
    useJobDetailData(jobId);

  const job = useMemo(() => normalizeServiceRequest(jobRaw, catalogMap), [jobRaw, catalogMap]);
  const createdLabel = useMemo(() => formatDateTimeDa(jobRaw?.created_at), [jobRaw]);

  const inferredRole = useMemo(() => computeViewerRole(job, uid), [job, uid]);
  const role = useMemo(
    () => navViewAs || (inferredRole === "otherProvider" ? "provider" : inferredRole),
    [navViewAs, inferredRole]
  );

  const P = useMemo(() => derivePermissions(job, role, uid), [job, role, uid]);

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

  const title = job?.service_name || job?.title || "Opgave";
  const locationLabel = job?.locationParsed?.label || "";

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

  const ai = useMemo(() => recommendBid(activeBids || []), [activeBids]);
  const recommendedId = ai?.bestId || null;

  const primaryCta = useMemo(
    () =>
      getPrimaryCta({
        P,
        saving,
        hasLocation: !!job?.locationParsed,
        role,
        bidsCount,
      }),
    [P, saving, job?.locationParsed, role, bidsCount]
  );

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

  const onBid = useCallback(async () => {
    if (!uid) return Alert.alert("Ikke logget ind", "Log ind for at byde.");
    if (!job?.id) return;

    setSaving(true);
    try {
      await placeBid({ jobId: job.id, uid, price, message });
      setPrice("");
      setMessage("");
      await reload();
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke afgive bud.");
    } finally {
      setSaving(false);
    }
  }, [uid, job, price, message, reload, setSaving]);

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
    navigation.navigate("FinishJob", { jobId });
  }, [uid, jobId, navigation]);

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
  }, [uid, jobId, reload, setSaving]);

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

  // ✅ NEW: åbner BoatDetails
  const onOpenBoat = useCallback(() => {
    const boatId =
      boat?.id ??
      jobRaw?.boat_id ??
      job?.boat_id ??
      jobRaw?.boat?.id ??
      null;

    if (!boatId) {
      Alert.alert("Ingen båd", "Denne opgave er ikke knyttet til en båd.");
      return;
    }

    navigation.navigate("BoatDetails", { boatId });
  }, [navigation, boat?.id, jobRaw?.boat_id, job?.boat_id, jobRaw?.boat?.id]);

  // ✅ scroll-to-bids bridge (fra view)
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
    if (primaryCta.action === "route") return openRoute();

    return onBack();
  }, [primaryCta, price, onBid, onStart, onComplete, openChat, openRoute, onBack]);

  const toggleDesc = useCallback(() => setDescExpanded((v) => !v), []);

  const onPressBid = useCallback(
    (bid) => {
      if (!bid?.id) return;
      navigation.navigate("BidDetail", { jobId, bidId: bid.id });
    },
    [navigation, jobId]
  );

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
      openRoute={openRoute}
      openChat={openChat}
      onOpenBoat={onOpenBoat}         // ✅ ny prop
      onCancelProvider={onCancelProvider}
      onDeleteRequest={onDeleteRequest}
      onPrimaryPress={onPrimaryPress}
      primaryCta={primaryCta}
      myBid={myBidRow ? DKK(myBidRow.price) : null}
      bids={bids}
      ai={ai}
      recommendedId={recommendedId}
      onPressBid={onPressBid}
      registerScrollToBids={(fn) => (scrollToBidsRef.current = fn)}
      autoFocusSection={focus}
      flash={flash}
      canDeleteIcon={P.canDeleteRequest}
    />
  );
}
