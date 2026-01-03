// /components/mechanics/requests/JobDetailScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  ScrollView,
  TextInput,
  Image,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { useRoute, useNavigation } from "@react-navigation/native";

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
} from "../../../services/requestsService";

/** Rolle + permissions (enkelt, robust) */
function computeViewerRole(job, uid) {
  if (!job) return "unknown";
  if (!uid) return "guest";

  const ownerId = job?.owner_id ?? null;
  const providerId = job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;

  if (ownerId && String(uid) === String(ownerId)) return "owner";
  if (providerId && String(uid) === String(providerId)) return "provider";
  return "otherProvider";
}

function derivePermissions(job, role, uid) {
  const status = String(job?.status || "open");
  const providerId = job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;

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

function InfoRow({ label, value }) {
  if (!value) return null;
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={styles.sectionTitle}>{label}</Text>
      <Text style={styles.sectionText}>{value}</Text>
    </View>
  );
}

export default function JobDetailScreen() {
  const route = useRoute();
  const navigation = useNavigation();

  const jobId = route?.params?.jobId;
  const navViewAs = route?.params?.viewAs;

  const [uid, setUid] = useState(null);
  const [catalogMap, setCatalogMap] = useState({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [jobRaw, setJobRaw] = useState(null);
  const [boat, setBoat] = useState(null);
  const [bids, setBids] = useState([]);

  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");

  const reload = useCallback(async () => {
    if (!jobId) return;
    setLoading(true);
    try {
      const [id, map, sr] = await Promise.all([
        getCurrentUserId(),
        getServiceCatalogMap(),
        getJobDetail(jobId),
      ]);

      setUid(id);
      setCatalogMap(map || {});
      setJobRaw(sr || null);

      // boat relation hvis den kom med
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
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const job = useMemo(() => normalizeServiceRequest(jobRaw, catalogMap), [jobRaw, catalogMap]);

  const createdLabel = useMemo(() => formatDateTimeDa(jobRaw?.created_at), [jobRaw]);

  const inferredRole = useMemo(() => computeViewerRole(job, uid), [job, uid]);
  const role = useMemo(() => navViewAs || (inferredRole === "otherProvider" ? "provider" : inferredRole), [navViewAs, inferredRole]);
  const P = useMemo(() => derivePermissions(job, role, uid), [job, role, uid]);

  const myBid = useMemo(() => {
    if (!uid) return null;
    return (bids || []).find((b) => String(b.provider_id) === String(uid)) || null;
  }, [bids, uid]);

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

  const onComplete = useCallback(async () => {
    if (!uid || !jobId) return;
    setSaving(true);
    try {
      await updateJobStatus({ jobId, uid, status: "completed" });
      await reload();
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke afslutte jobbet.");
    } finally {
      setSaving(false);
    }
  }, [uid, jobId, reload]);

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
      </View>
    );
  }

  const cover = job.image_url;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: 24 }}>
      {/* Cover */}
      {!!cover && (
        <Image source={{ uri: cover }} style={{ width: "100%", height: 260 }} resizeMode="cover" />
      )}

      <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.title}>{job.service_name || job.title || "Opgave"}</Text>
          </View>

          {!!createdLabel && <Text style={styles.created}>Oprettet: {createdLabel}</Text>}

          {!!job.description && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Beskrivelse</Text>
              <Text style={styles.sectionText}>{job.description}</Text>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Detaljer</Text>

            <InfoRow label="Budget" value={Number.isFinite(Number(job.budget)) ? DKK(job.budget) : ""} />
            <InfoRow label="Deadline" value={job.deadlineLabel || ""} />
            <InfoRow
              label="Status"
              value={String(job.status || "").replaceAll("_", " ")}
            />
          </View>

          {!!boat && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Båd</Text>
              <Text style={styles.sectionText}>
                {boat.name || "Båd"}{!!boat.model ? ` • ${boat.model}` : ""}{!!boat.year ? ` • ${boat.year}` : ""}
              </Text>
              <Text style={styles.sectionText}>
                {!!boat.length ? `Længde: ${boat.length}m  ` : ""}
                {!!boat.width ? `Bredde: ${boat.width}m  ` : ""}
                {!!boat.draft ? `Dybgang: ${boat.draft}m` : ""}
              </Text>
            </View>
          )}

          {/* Lokation + map preview */}
          {!!job.locationParsed && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Lokation</Text>
              {!!job.locationParsed.label && (
                <Text style={styles.sectionText}>{job.locationParsed.label}</Text>
              )}

              <View style={{ marginTop: 10, height: 160, borderRadius: 14, overflow: "hidden" }}>
                <MapView
                  pointerEvents="none"
                  style={{ flex: 1 }}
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
              </View>
            </View>
          )}
        </View>

        <View style={styles.spacer} />

        {/* Actions (tildelt provider) */}
        {P.canOpenChat && (
          <TouchableOpacity style={styles.btnPrimary} onPress={openChat} disabled={saving}>
            <Text style={styles.btnPrimaryText}>Åbn chat</Text>
          </TouchableOpacity>
        )}

        {!!job.locationParsed && (P.canStart || P.canComplete || P.canCancelAsProvider) && (
          <TouchableOpacity style={styles.btnPrimary} onPress={openRoute} disabled={saving}>
            <Text style={styles.btnPrimaryText}>Åbn rute</Text>
          </TouchableOpacity>
        )}

        {(P.canStart || P.canComplete || P.canCancelAsProvider) && (
          <View style={[styles.section, { gap: 10 }]}>
            {P.canStart && (
              <TouchableOpacity disabled={saving} onPress={onStart} style={styles.btnPrimary}>
                <Text style={styles.btnPrimaryText}>{saving ? "Starter…" : "Start job"}</Text>
              </TouchableOpacity>
            )}

            {P.canComplete && (
              <TouchableOpacity disabled={saving} onPress={onComplete} style={styles.btnSuccess}>
                <Text style={styles.btnSuccessText}>{saving ? "Afslutter…" : "Afslut job"}</Text>
              </TouchableOpacity>
            )}

            {P.canCancelAsProvider && (
              <TouchableOpacity disabled={saving} onPress={onCancel} style={styles.btnDanger}>
                <Text style={styles.btnDangerText}>{saving ? "Annullerer…" : "Annullér job"}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Bud */}
        {P.canBid && (
          <View style={styles.bidBox}>
            <Text style={styles.sectionTitle}>Afgiv dit bud</Text>

            {!!myBid && (
              <Text style={[styles.sectionText, { marginTop: 8 }]}>
                Dit seneste bud: <Text style={{ fontWeight: "900" }}>{DKK(myBid.price)}</Text>
              </Text>
            )}

            <TextInput
              style={styles.input}
              placeholder="Pris (DKK)"
              keyboardType="numeric"
              value={price}
              onChangeText={setPrice}
              editable={!saving}
            />

            <TextInput
              style={[styles.input, { height: 80 }]}
              placeholder="Besked til ejeren"
              multiline
              value={message}
              onChangeText={setMessage}
              editable={!saving}
            />

            <TouchableOpacity disabled={saving} onPress={onBid} style={styles.btnPrimary}>
              <Text style={styles.btnPrimaryText}>{saving ? "Sender…" : "Byd på opgaven"}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
