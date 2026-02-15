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
  updateBid, // ✅ NY
  withdrawBid, // ✅ NY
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

  const title = job?.title || job?.payload?.title || job?.service_name || "Opgave";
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

  // ✅ Byd: hvis du allerede har et aktivt bud -> opdater det
  const onBid = useCallback(async () => {
    if (!uid) return Alert.alert("Ikke logget ind", "Log ind for at byde.");
    if (!job?.id) return;

    setSaving(true);
    try {
      if (myBidRow?.id) {
        await updateBid({ bidId: myBidRow.id, uid, price, message });
        navigation.setParams({ flash: "Bud opdateret" });
      } else {
        await placeBid({ jobId: job.id, uid, price, message });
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
  }, [uid, job, myBidRow, price, message, reload, setSaving, navigation]);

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
      onPressBid={onPressBid}
      registerScrollToBids={(fn) => (scrollToBidsRef.current = fn)}
      autoFocusSection={focus}
      flash={flash}
      canDeleteIcon={P.canDeleteRequest}
      canEditIcon={P.canEditRequest}
      onEditRequest={onEditRequest}
      canWithdrawMyBid={canWithdrawMyBid}
      onWithdrawMyBid={onWithdrawMyBid}
    />
  );
}
