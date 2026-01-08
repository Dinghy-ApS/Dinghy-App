import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  ScrollView,
  TextInput,
  StatusBar,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { useRoute, useNavigation, useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import RequestMediaCarousel from "./RequestMediaCarousel";
import styles from "../../../styles/mechanics/requests/jobDetailStyles";

import {
  DKK,
  formatDateTimeDa,
  getCurrentUserId,
  getServiceCatalogMap,
  getJobDetail,
  listBidsForJob,
  normalizeServiceRequest,
  openMapsRoute,
  placeBid,
  updateJobStatus,
  cancelAssignedJob,
  moneyOrNull,
} from "../../../services/requestsService";

/** Rolle + permissions (enkelt, robust) */
function computeViewerRole(job, uid) {
  if (!job) return "unknown";
  if (!uid) return "guest";

  const ownerId = job?.owner_id ?? null;
  const providerId =
    job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;

  if (ownerId && String(uid) === String(ownerId)) return "owner";
  if (providerId && String(uid) === String(providerId)) return "provider";
  return "otherProvider";
}

function derivePermissions(job, role, uid) {
  const status = String(job?.status || "open");
  const providerId =
    job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;

  const isAssignedProvider = Boolean(uid && providerId && String(uid) === String(providerId));
  const isOpen = status === "open";
  const isAssigned = status === "assigned" || status === "accepted" || status === "booked";
  const isInProgress = status === "in_progress";

  return {
    status,
    canBid: role === "provider" && isOpen && !providerId,
    canOpenChat: isAssignedProvider && (isAssigned || isInProgress),
    canStart: isAssignedProvider && (isAssigned || isOpen) && !isInProgress,
    canComplete: isAssignedProvider && isInProgress,
    canCancelAsProvider: isAssignedProvider && (isAssigned || isInProgress),
  };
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
  } else if (s === "assigned" || s === "accepted" || s === "booked") {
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
  }

  return (
    <View style={[styles.pill, pillStyle]}>
      <View style={[styles.pillDot, dotStyle]} />
      <Text style={[styles.pillText, textStyle]}>{label}</Text>
    </View>
  );
}

export default function JobDetailScreen() {
  const route = useRoute();
  const navigation = useNavigation();

  const jobId = route?.params?.jobId;
  const navViewAs = route?.params?.viewAs;

  const scrollRef = useRef(null);
  const priceRef = useRef(null);

  const [uid, setUid] = useState(null);
  const [catalogMap, setCatalogMap] = useState({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [jobRaw, setJobRaw] = useState(null);
  const [boat, setBoat] = useState(null);
  const [bids, setBids] = useState([]);

  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [descExpanded, setDescExpanded] = useState(false);

  useEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const firstFocusRef = useRef(true);

  const reload = useCallback(
    async ({ silent = false } = {}) => {
      if (!jobId) return;

      if (!silent) setLoading(true);
      try {
        const [id, map, sr] = await Promise.all([
          getCurrentUserId(),
          getServiceCatalogMap(),
          getJobDetail(jobId),
        ]);

        setUid(id);
        setCatalogMap(map || {});
        setJobRaw(sr || null);

        const b = sr?.boat ?? sr?.boats ?? null;
        setBoat(Array.isArray(b) ? b[0] : b || null);

        const bidRows = await listBidsForJob(jobId);
        setBids(Array.isArray(bidRows) ? bidRows : []);
      } catch (e) {
        console.error("JobDetail reload error:", e);
        Alert.alert("Fejl", e?.message || "Kunne ikke hente job.");
        setJobRaw(null);
        setBoat(null);
        setBids([]);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [jobId]
  );

  useFocusEffect(
    useCallback(() => {
      const silent = !firstFocusRef.current;
      firstFocusRef.current = false;
      reload({ silent });
    }, [reload])
  );

  const job = useMemo(() => normalizeServiceRequest(jobRaw, catalogMap), [jobRaw, catalogMap]);
  const createdLabel = useMemo(() => formatDateTimeDa(jobRaw?.created_at), [jobRaw]);

  const inferredRole = useMemo(() => computeViewerRole(job, uid), [job, uid]);
  const role = useMemo(
    () => navViewAs || (inferredRole === "otherProvider" ? "provider" : inferredRole),
    [navViewAs, inferredRole]
  );

  const P = useMemo(() => derivePermissions(job, role, uid), [job, role, uid]);

  const myBid = useMemo(() => {
    if (!uid) return null;
    return (bids || []).find((b) => String(b.provider_id) === String(uid)) || null;
  }, [bids, uid]);

  const title = job?.service_name || job?.title || "Opgave";
  const locationLabel = job?.locationParsed?.label || "";

  const priceLabel = useMemo(() => {
    const accepted = moneyOrNull(job?.accepted_price);
    const budget = moneyOrNull(job?.budget);
    if (accepted !== null) return DKK(accepted);
    if (budget !== null) return DKK(budget);
    return "—";
  }, [job]);

  const primaryCta = useMemo(() => {
    if (P.canBid) return { label: saving ? "Sender…" : "Byd", onPress: "bid" };
    if (P.canComplete) return { label: saving ? "Åbner…" : "Dokumentér & afslut", onPress: "complete" };
    if (P.canStart) return { label: saving ? "Starter…" : "Start", onPress: "start" };
    if (P.canOpenChat) return { label: "Chat", onPress: "chat" };
    if (job?.locationParsed) return { label: "Rute", onPress: "route" };
    return { label: "OK", onPress: "back" };
  }, [P, saving, job?.locationParsed]);

  const onBack = useCallback(() => navigation.goBack(), [navigation]);

  // ✅ Åbn fullscreen viewer (image/video)
  const onOpenMedia = useCallback(
    ({ index, item, resolved }) => {
      if (!item?.uri) return;

      if (item.type === "video") {
        navigation.navigate("RequestVideoViewer", {
          uri: item.uri,
          title: "Video",
        });
        return;
      }

      const images = (resolved || [])
        .filter((x) => x?.type === "image" && x?.uri)
        .map((x) => ({ uri: x.uri }));

      if (!images.length) return;

      const startIndex = (resolved || [])
        .slice(0, index)
        .filter((x) => x?.type === "image" && x?.uri).length;

      navigation.navigate("RequestMediaViewer", {
        images,
        startIndex,
      });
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
      Alert.alert("Bud sendt", "Dit bud er blevet sendt.");
      await reload();
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke afgive bud.");
    } finally {
      setSaving(false);
    }
  }, [uid, job, price, message, reload]);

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
  }, [uid, jobId, reload]);

  const onComplete = useCallback(() => {
    if (!uid || !jobId) return;
    navigation.navigate("FinishJob", { jobId });
  }, [uid, jobId, navigation]);

  const onCancel = useCallback(() => {
    if (!uid || !jobId) return;

    Alert.alert("Annullér jobbet?", "Det vil frigive opgaven igen til andre mekanikere.", [
      { text: "Fortryd", style: "cancel" },
      {
        text: "Annullér",
        style: "destructive",
        onPress: async () => {
          setSaving(true);
          try {
            await cancelAssignedJob({ jobId, uid });
            await reload();
          } catch (e) {
            Alert.alert("Fejl", e?.message || "Kunne ikke annullere jobbet.");
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  }, [uid, jobId, reload]);

  const openRoute = useCallback(async () => {
    const loc = job?.locationParsed;
    if (!loc) return Alert.alert("Ingen lokation", "Denne opgave har ingen lokation.");
    const ok = await openMapsRoute(loc);
    if (!ok) Alert.alert("Kunne ikke åbne Maps", "Prøv igen eller opdater din enhed.");
  }, [job]);

  const openChat = useCallback(() => {
    if (!job?.owner_id || !job?.acceptedProviderId) {
      return Alert.alert("Chat ikke tilgængelig", "Chat bliver tilgængelig når opgaven er tildelt.");
    }
    navigation.navigate("Chat", {
      jobId: job.id,
      ownerId: job.owner_id,
      providerId: job.acceptedProviderId,
      otherName: "Bådejer",
    });
  }, [navigation, job]);

  const onPrimaryPress = useCallback(() => {
    if (primaryCta.onPress === "bid") {
      if (!String(price || "").trim()) {
        scrollRef.current?.scrollTo({ y: 520, animated: true });
        setTimeout(() => priceRef.current?.focus?.(), 250);
        return;
      }
      onBid();
      return;
    }

    if (primaryCta.onPress === "start") return onStart();
    if (primaryCta.onPress === "complete") return onComplete();
    if (primaryCta.onPress === "chat") return openChat();
    if (primaryCta.onPress === "route") return openRoute();
    return onBack();
  }, [primaryCta, price, onBid, onStart, onComplete, openChat, openRoute, onBack]);

  const toggleDesc = useCallback(() => setDescExpanded((v) => !v), []);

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

  return (
    <View style={styles.root}>
      <StatusBar translucent barStyle="dark-content" backgroundColor="transparent" />

      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* COVER */}
        <View style={styles.coverWrap}>
          <RequestMediaCarousel
            media={job?.media}
            imageStyle={styles.coverImage}
            placeholderStyle={styles.coverPlaceholder}
            hideWhenEmpty={false}
            placeholderText="HarborHub"
            onPressMedia={onOpenMedia} // ✅
          />

          <View style={styles.coverFade} />

          {/* Top actions */}
          <View style={styles.topActions}>
            <TouchableOpacity onPress={onBack} style={styles.circleBtn} activeOpacity={0.9}>
              <Ionicons name="arrow-back" size={18} color={styles._iconText.color} />
            </TouchableOpacity>

            <View style={styles.topRightActions}>
              <TouchableOpacity
                onPress={() => Alert.alert("Del", "Del-knap kan kobles på senere.")}
                style={styles.circleBtn}
                activeOpacity={0.9}
              >
                <Ionicons name="share-outline" size={18} color={styles._iconText.color} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => Alert.alert("Favorit", "Favorit kan kobles på senere.")}
                style={styles.circleBtn}
                activeOpacity={0.9}
              >
                <Ionicons name="heart-outline" size={18} color={styles._iconText.color} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* SHEET */}
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeaderLeft}>
              <Text style={styles.title} numberOfLines={2}>
                {title}
              </Text>

              {!!createdLabel && <Text style={styles.created}>Oprettet: {createdLabel}</Text>}

              {!!locationLabel && (
                <Text style={styles.subtle} numberOfLines={2}>
                  {locationLabel}
                </Text>
              )}
            </View>

            <StatusPill status={job.status} />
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
              <Text style={styles.factValue}>{job.deadlineLabel || "—"}</Text>
            </View>

            <View style={styles.factDivider} />

            <View style={styles.fact}>
              <View style={styles.factIconWrap}>
                <Ionicons name="construct-outline" size={18} color={styles._iconPrimary.color} />
              </View>
              <Text style={styles.factLabel}>Type</Text>
              <Text style={styles.factValue} numberOfLines={1}>
                {job.service_name || "—"}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          {!!job.description && (
            <View style={styles.section}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="document-text-outline" size={18} color={styles._iconMuted.color} />
                <Text style={styles.sectionTitle}>Beskrivelse</Text>
              </View>

              <Text style={styles.sectionText} numberOfLines={descExpanded ? 0 : 4}>
                {job.description}
              </Text>

              <TouchableOpacity onPress={toggleDesc} activeOpacity={0.85} style={styles.linkBtn}>
                <Text style={styles.linkBtnText}>{descExpanded ? "Vis mindre" : "Vis mere"}</Text>
              </TouchableOpacity>
            </View>
          )}

          {!!boat && (
            <>
              <View style={styles.divider} />
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="boat-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Båd</Text>
                </View>

                <Text style={styles.sectionText}>
                  {boat.name || "Båd"}
                  {!!boat.model ? ` • ${boat.model}` : ""}
                  {!!boat.year ? ` • ${boat.year}` : ""}
                </Text>

                <Text style={styles.sectionText}>
                  {!!boat.length ? `Længde: ${boat.length}m  ` : ""}
                  {!!boat.width ? `Bredde: ${boat.width}m  ` : ""}
                  {!!boat.draft ? `Dybgang: ${boat.draft}m` : ""}
                </Text>
              </View>
            </>
          )}

          {!!job.locationParsed && (
            <>
              <View style={styles.divider} />
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="location-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Her skal du være</Text>
                </View>

                {!!job.locationParsed.label && (
                  <Text style={styles.sectionText}>{job.locationParsed.label}</Text>
                )}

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

          {/* Bid inputs */}
          {P.canBid && (
            <>
              <View style={styles.divider} />
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="pricetag-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Afgiv dit bud</Text>
                </View>

                {!!myBid && (
                  <Text style={styles.myBidText}>
                    Dit seneste bud: <Text style={styles.myBidStrong}>{DKK(myBid.price)}</Text>
                  </Text>
                )}

                <TextInput
                  ref={priceRef}
                  style={styles.input}
                  placeholder="Pris (DKK)"
                  keyboardType="numeric"
                  value={price}
                  onChangeText={setPrice}
                  editable={!saving}
                  returnKeyType="next"
                />

                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  placeholder="Besked til ejeren (valgfrit)"
                  multiline
                  value={message}
                  onChangeText={setMessage}
                  editable={!saving}
                />
              </View>
            </>
          )}

          {/* Secondary actions */}
          {(P.canOpenChat || P.canCancelAsProvider) && (
            <>
              <View style={styles.divider} />
              <View style={styles.sectionActions}>
                {P.canOpenChat && (
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={openChat}
                    disabled={saving}
                    activeOpacity={0.9}
                  >
                    <View style={styles.btnRow}>
                      <Ionicons
                        name="chatbubble-ellipses-outline"
                        size={18}
                        color={styles._iconText.color}
                      />
                      <Text style={styles.secondaryBtnText}>Åbn chat</Text>
                    </View>
                  </TouchableOpacity>
                )}

                {P.canCancelAsProvider && (
                  <TouchableOpacity
                    style={styles.dangerBtn}
                    onPress={onCancel}
                    disabled={saving}
                    activeOpacity={0.9}
                  >
                    <View style={styles.btnRow}>
                      <Ionicons
                        name="close-circle-outline"
                        size={18}
                        color={styles._iconDanger.color}
                      />
                      <Text style={styles.dangerBtnText}>Annullér job</Text>
                    </View>
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* Sticky bottom bar */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomLeft}>
          <Text style={styles.bottomPrice}>{priceLabel}</Text>
          <Text style={styles.bottomSub} numberOfLines={1}>
            {job.deadlineLabel ? `Deadline: ${job.deadlineLabel}` : "Detaljer"}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.ctaBtn, saving && styles.ctaBtnDisabled]}
          onPress={onPrimaryPress}
          disabled={saving}
          activeOpacity={0.9}
        >
          <View style={styles.btnRow}>
            <Ionicons
              name={
                primaryCta.onPress === "bid"
                  ? "paper-plane-outline"
                  : primaryCta.onPress === "start"
                  ? "play-outline"
                  : primaryCta.onPress === "complete"
                  ? "checkmark-done-outline"
                  : primaryCta.onPress === "chat"
                  ? "chatbubble-ellipses-outline"
                  : primaryCta.onPress === "route"
                  ? "navigate-outline"
                  : "checkmark-outline"
              }
              size={18}
              color={styles._iconOnPrimary.color}
            />
            <Text style={styles.ctaBtnText}>{primaryCta.label}</Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
}
