// /components/mechanics/JobDetailScreen.js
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
import { useRoute, useNavigation } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import styles from "../../../styles/mechanics/requests/jobDetailStyles";

function DKK(n) {
  return Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";
}

/** Flatten service catalog -> [{id,name}] */
function flattenLeaves(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const n of nodes) {
    if (!n) continue;
    if (Array.isArray(n.children) && n.children.length) {
      flattenLeaves(n.children, acc);
    } else if (n?.id && n?.name) {
      acc.push({ id: String(n.id), name: String(n.name) });
    }
  }
  return acc;
}

function safeJson(obj) {
  return obj && typeof obj === "object" ? obj : {};
}

function toDateSafe(value) {
  try {
    if (!value) return null;
    if (value instanceof Date) return value;
    // Supabase timestamptz kommer typisk som ISO-string
    if (typeof value === "string") {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Find "hvem ser skærmen" ud fra job + current uid.
 * Returnerer én af: "owner" | "provider" | "otherProvider" | "guest" | "unknown"
 */
function computeViewerRole(job, uid) {
  if (!job) return "unknown";
  if (!uid) return "guest";

  const ownerId = job?.owner_id ?? null;

  // "provider" kan være gemt flere steder i jeres data (afhængig af flow)
  const acceptedProviderId =
    job?.acceptedProviderId ??
    job?.accepted_provider_id ??
    job?.provider_id ??
    job?.providerId ??
    null;

  if (ownerId && String(uid) === String(ownerId)) return "owner";
  if (acceptedProviderId && String(uid) === String(acceptedProviderId)) return "provider";

  return "otherProvider";
}

/**
 * Permissions for UI’en på JobDetailScreen.
 * NOTE: Vi bruger både "role" (route param / inferred) og uid for at kunne afgøre
 * om brugeren faktisk er ejeren/den tildelte mekaniker.
 */
function derivePermissions(job, role, uid) {
  const statusRaw = job?.status ?? "open";

  // Normalisér status lidt (så UI ikke går i stykker hvis der kommer forskellige værdier)
  const status = String(statusRaw);

  const ownerId = job?.owner_id ?? null;
  const acceptedProviderId =
    job?.acceptedProviderId ??
    job?.accepted_provider_id ??
    job?.provider_id ??
    job?.providerId ??
    null;

  const acceptedBidId = job?.acceptedBidId ?? job?.accepted_bid_id ?? null;

  const isOwner = Boolean(uid && ownerId && String(uid) === String(ownerId));
  const isAssignedProvider = Boolean(
    uid && acceptedProviderId && String(uid) === String(acceptedProviderId)
  );

  const hasAssignment = Boolean(acceptedProviderId || acceptedBidId);

  // Hjælpere til status checks (tillader flere mulige navne)
  const isOpen = status === "open";
  const isAssigned = status === "assigned" || status === "accepted" || status === "booked";
  const isInProgress = status === "in_progress";
  const isCompleted = status === "completed";
  const isCancelled = status === "cancelled" || status === "canceled";

  // Hvilke “roller” må byde? I din skærm bruges provider-rollen til mekanikere.
  // "otherProvider" bliver mappet til "provider" lidt længere nede, men vi er defensive.
  const isProviderView = role === "provider" || role === "otherProvider";

  return {
    status,

    // Chat: kræver at opgaven er tildelt (eller accepteret bud) og at det er owner eller tildelt provider
    canOpenChat: hasAssignment && (isOwner || isAssignedProvider),

    // Ejer kan se accepteret bud / pris når der faktisk er accepteret noget
    showAcceptedBidToOwner: isOwner && Boolean(acceptedBidId || job?.accepted_price || acceptedProviderId),

    // Byde: kun “andre mekanikere” på åbent job, og kun hvis der ikke allerede er tildelt/accept
    canBid: isProviderView && isOpen && !hasAssignment,

    // Start/afslut/annullér: kun tildelt mekaniker
    // (Du kan stramme/løsne logikken hvis jeres status-flow er anderledes)
    canStart: isAssignedProvider && (isAssigned || isOpen) && !isInProgress && !isCompleted && !isCancelled,
    canComplete: isAssignedProvider && isInProgress,
    canCancelAsProvider:
      isAssignedProvider && (isAssigned || isInProgress) && !isCompleted && !isCancelled,
  };
}

async function getAcceptedProviderName(providerId) {
  if (!providerId) return "";

  // NOTE: RLS kan blokere disse reads - derfor er alt try/catch.
  try {
    const { data: prov, error: provErr } = await supabase
      .from("providers")
      .select("company_name")
      .eq("profile_id", providerId)
      .maybeSingle();
    if (provErr) throw provErr;

    if (prov?.company_name) return prov.company_name;
  } catch {}

  try {
    const { data: p, error } = await supabase
      .from("profiles")
      .select("full_name,email")
      .eq("id", providerId)
      .maybeSingle();
    if (error) throw error;

    return p?.full_name || p?.email || "Mekaniker";
  } catch {}

  return "Mekaniker";
}

export default function JobDetailScreen() {
  const route = useRoute();
  const navigation = useNavigation();

  const jobId = route?.params?.jobId;
  const navViewAs = route?.params?.viewAs;

  const [uid, setUid] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [job, setJob] = useState(null); // raw service_requests row
  const [boat, setBoat] = useState(null); // optional
  const [bids, setBids] = useState([]);

  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [acceptedProviderName, setAcceptedProviderName] = useState("");

  // service leafId -> name
  const [serviceNameById, setServiceNameById] = useState({});

  // 0) current user id
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!alive) return;
        setUid(data?.session?.user?.id ?? null);
      } catch (e) {
        console.warn("JobDetailScreen: kunne ikke hente session:", e?.message);
        if (alive) setUid(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // 1) Hent service-katalog (til visning af navn i stedet for ID)
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase
          .from("app_meta")
          .select("value")
          .eq("key", "service_catalog")
          .maybeSingle();

        if (error) throw error;

        const value = data?.value;
        const catalog = Array.isArray(value?.catalog)
          ? value.catalog
          : Array.isArray(value)
          ? value
          : [];

        const leaves = flattenLeaves(catalog);
        const map = {};
        for (const l of leaves) map[l.id] = l.name;

        if (alive) setServiceNameById(map);
      } catch (e) {
        console.warn("JobDetailScreen: kunne ikke hente service_catalog:", e?.message);
        if (alive) setServiceNameById({});
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const normalizedJob = useMemo(() => {
    if (!job) return null;

    const payload = safeJson(job.payload);

    const leafId =
      payload?.service_type ||
      payload?.service_id ||
      payload?.service ||
      (Array.isArray(payload?.services) ? payload.services[0] : null) ||
      job?.service_type ||
      null;

    return {
      ...job,

      // Felter som permissions kigger efter:
      acceptedBidId: job.accepted_bid_id ?? payload?.accepted_bid_id ?? null,
      acceptedProviderId:
        job.accepted_provider_id ?? job.provider_id ?? payload?.acceptedProviderId ?? null,

      // Service display fallback
      service_type: leafId ? String(leafId) : null,
      service_name: payload?.service_name || job?.service_name || null,

      // Ekstra UI felter fra payload (hvis I bruger dem)
      budget: payload?.budget ?? job?.budget ?? null,
      image: payload?.image || job?.image || null,
      deadline: payload?.deadline || job?.deadline || null,
      address: payload?.address || job?.address || null,
      distanceText: payload?.distanceText || payload?.distance_text || job?.distanceText || null,

      payload,
    };
  }, [job]);

  const displayServiceTitle = useMemo(() => {
    if (!normalizedJob) return "Serviceforespørgsel";
    return (
      normalizedJob.service_name ||
      (normalizedJob.service_type ? serviceNameById[normalizedJob.service_type] : null) ||
      normalizedJob.service_type ||
      normalizedJob.title ||
      "Serviceforespørgsel"
    );
  }, [normalizedJob, serviceNameById]);

  const created = useMemo(() => {
    const d = toDateSafe(job?.created_at);
    if (!d) return "";
    try {
      return new Intl.DateTimeFormat("da-DK", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(d);
    } catch {
      return "";
    }
  }, [job]);

  // Rolle/permissions
  const inferredRole = useMemo(() => {
    if (!normalizedJob) return "unknown";
    return computeViewerRole(normalizedJob, uid);
  }, [normalizedJob, uid]);

  const role = useMemo(() => {
    return navViewAs || (inferredRole === "otherProvider" ? "provider" : inferredRole);
  }, [navViewAs, inferredRole]);

  // VIGTIGT: derivePermissions skal have uid for at kunne afgøre owner/assigned provider korrekt
  const P = useMemo(() => derivePermissions(normalizedJob, role, uid), [normalizedJob, role, uid]);

  const acceptedBid = useMemo(() => {
    if (!normalizedJob) return null;
    const acceptedId = normalizedJob.acceptedBidId;
    if (acceptedId) {
      const hit = bids.find((b) => String(b.id) === String(acceptedId));
      if (hit) return hit;
    }
    return bids.find((b) => b.accepted) || null;
  }, [bids, normalizedJob]);

  const reload = useCallback(async () => {
    if (!jobId) return;

    setLoading(true);
    try {
      // service_request
      const { data, error } = await supabase
        .from("service_requests")
        .select("*")
        .eq("id", jobId)
        .single();

      if (error) throw error;

      setJob(data);

      // bids (til denne request)
      const { data: bidRows, error: bidErr } = await supabase
        .from("bids")
        .select("*")
        .eq("service_request_id", jobId)
        .order("created_at", { ascending: false });

      if (bidErr) throw bidErr;
      setBids(Array.isArray(bidRows) ? bidRows : []);

      // accepted provider name (til owner view)
      const providerId = data?.provider_id ?? null;
      if (providerId) {
        const name = await getAcceptedProviderName(providerId);
        setAcceptedProviderName(name || "");
      } else {
        setAcceptedProviderName("");
      }

      // boat (valgfri) – kun hvis I har boat_id i payload
      const payload = safeJson(data?.payload);
      const boatId = payload?.boat_id || payload?.boatId || null;

      if (boatId && data?.owner_id) {
        // OBS: jeres RLS på boats kan gøre at providers ikke kan læse boat; derfor try/catch.
        try {
          const { data: b, error: bErr } = await supabase
            .from("boats")
            .select("*")
            .eq("id", boatId)
            .eq("owner_id", data.owner_id)
            .maybeSingle();

          if (!bErr) setBoat(b || null);
          else setBoat(null);
        } catch {
          setBoat(null);
        }
      } else {
        setBoat(null);
      }
    } catch (e) {
      console.error("JobDetail reload error:", e);
      Alert.alert("Fejl", "Kunne ikke hente service request.");
      setJob(null);
      setBids([]);
      setBoat(null);
      setAcceptedProviderName("");
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    if (jobId) reload();
  }, [jobId, reload]);

  // --- Bud
  const onBid = useCallback(async () => {
    if (!uid) return Alert.alert("Ikke logget ind", "Log ind for at byde.");
    if (!normalizedJob?.id) return;

    const p = parseInt(String(price).replace(/[^\d]/g, ""), 10);
    if (!Number.isFinite(p) || p <= 0) {
      return Alert.alert("Fejl", "Angiv en gyldig pris (tal) for dit bud.");
    }

    setSaving(true);
    try {
      const { error } = await supabase.from("bids").insert({
        service_request_id: normalizedJob.id,
        provider_id: uid,
        price: p,
        message: message?.trim() ? message.trim() : null,
        // status default 'active' i DB
      });

      if (error) throw error;

      setPrice("");
      setMessage("");
      Alert.alert("Bud sendt", "Dit bud er blevet sendt.");
      await reload();
    } catch (e) {
      Alert.alert("Fejl", "Kunne ikke afgive bud. " + (e?.message || ""));
    } finally {
      setSaving(false);
    }
  }, [uid, normalizedJob, price, message, reload]);

  // --- Mekaniker handlinger
  const onStart = useCallback(async () => {
    if (!uid || !jobId) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("service_requests")
        .update({ status: "in_progress", updated_at: new Date().toISOString() })
        .eq("id", jobId)
        .eq("provider_id", uid);

      if (error) throw error;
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
      const { error } = await supabase
        .from("service_requests")
        .update({ status: "completed", updated_at: new Date().toISOString() })
        .eq("id", jobId)
        .eq("provider_id", uid);

      if (error) throw error;
      await reload();
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke afslutte jobbet.");
    } finally {
      setSaving(false);
    }
  }, [uid, jobId, reload]);

  const onCancel = useCallback(() => {
    if (!uid || !jobId) return;

    Alert.alert(
      "Annullér jobbet?",
      "Det vil frigive opgaven igen til andre mekanikere.",
      [
        { text: "Fortryd", style: "cancel" },
        {
          text: "Annullér",
          style: "destructive",
          onPress: async () => {
            setSaving(true);
            try {
              // Først: prøv RPC hvis I har en security definer funktion (anbefalet pga RLS)
              const rpcTry = await supabase.rpc("cancel_assigned_job", { job_id: jobId });
              if (rpcTry?.error) {
                // fallback: direkte update (kan fejle pga RLS, men vi prøver)
                const { error } = await supabase
                  .from("service_requests")
                  .update({
                    status: "open",
                    provider_id: null,
                    accepted_bid_id: null,
                    updated_at: new Date().toISOString(),
                  })
                  .eq("id", jobId)
                  .eq("provider_id", uid);

                if (error) throw error;
              }

              await reload();
            } catch (e) {
              Alert.alert("Fejl", e?.message || "Kunne ikke annullere jobbet.");
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  }, [uid, jobId, reload]);

  const openChat = useCallback(() => {
    if (!normalizedJob?.owner_id || !normalizedJob?.acceptedProviderId) {
      return Alert.alert(
        "Chat ikke tilgængelig",
        "Chatten er først tilgængelig, når opgaven er tildelt."
      );
    }

    const otherName = role === "owner" ? "Mekaniker" : "Bådejer";
    navigation.navigate("Chat", {
      jobId: normalizedJob.id,
      ownerId: normalizedJob.owner_id,
      providerId: normalizedJob.acceptedProviderId,
      otherName,
    });
  }, [navigation, normalizedJob, role]);

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter service request…</Text>
      </View>
    );
  }

  if (!normalizedJob) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundTitle}>Ikke fundet</Text>
        <Text style={styles.notFoundText}>Prøv at gå tilbage til oversigten.</Text>
      </View>
    );
  }

  // Skjul chat-knappen helt for ejeren – den findes i OwnerAssignedScreen
  const showChatButton = P.canOpenChat && role !== "owner";

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.cardHeader}>
          <Text style={styles.title}>{displayServiceTitle}</Text>
        </View>

        {!!created && <Text style={styles.created}>Oprettet: {created}</Text>}

        {/* Billede */}
        {!!normalizedJob.image && (
          <Image
            source={{ uri: normalizedJob.image }}
            style={{ width: "100%", height: 220, borderRadius: 12, marginTop: 12 }}
            resizeMode="cover"
          />
        )}

        {/* Beskrivelse */}
        {!!normalizedJob.description && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Beskrivelse</Text>
            <Text style={styles.sectionText}>{normalizedJob.description}</Text>
          </View>
        )}

        {/* Detaljer */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Detaljer</Text>

          {!!boat?.name && <Text style={styles.sectionText}>Båd: {boat.name}</Text>}

          {Number.isFinite(Number(normalizedJob.budget)) && (
            <Text style={styles.sectionText}>Budget: {DKK(normalizedJob.budget)}</Text>
          )}

          {!!normalizedJob.deadline && (
            <Text style={styles.sectionText}>
              Deadline:{" "}
              {normalizedJob.deadline === "flexible"
                ? "Fleksibel"
                : (() => {
                    const d = toDateSafe(normalizedJob.deadline);
                    return d ? d.toLocaleDateString("da-DK") : String(normalizedJob.deadline);
                  })()}
            </Text>
          )}

          {!!normalizedJob.address && (
            <Text style={styles.sectionText}>Adresse: {normalizedJob.address}</Text>
          )}

          {!!normalizedJob.distanceText && (
            <Text style={styles.sectionText}>Afstand: {normalizedJob.distanceText}</Text>
          )}
        </View>

        {/* Accepteret bud → kun ejer efter accept */}
        {P.showAcceptedBidToOwner && (acceptedBid || normalizedJob?.accepted_price) && (
          <View style={[styles.section, { paddingTop: 0 }]}>
            <Text style={styles.sectionTitle}>Accepteret bud</Text>
            <View
              style={{
                marginTop: 6,
                padding: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: "#E5E7EB",
                backgroundColor: "#F9FAFB",
              }}
            >
              <Text style={{ fontWeight: "700" }}>
                {DKK(
                  Number.isFinite(Number(normalizedJob?.accepted_price))
                    ? normalizedJob.accepted_price
                    : acceptedBid?.price
                )}
              </Text>

              {!!acceptedProviderName && (
                <Text style={{ color: "#6B7280", marginTop: 2 }}>{acceptedProviderName}</Text>
              )}
            </View>
          </View>
        )}
      </View>

      <View style={styles.spacer} />

      {/* Chat (kun når relevant) */}
      {showChatButton && (
        <TouchableOpacity style={styles.btnPrimary} onPress={openChat} disabled={saving}>
          <Text style={styles.btnPrimaryText}>Åbn chat</Text>
        </TouchableOpacity>
      )}

      {/* Mekaniker-knapper (start/afslut/annullér) */}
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
              <Text style={styles.btnDangerText}>
                {saving ? "Annullerer…" : "Annullér job"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Bud-form → andre mekanikere på åbent job */}
      {P.canBid && (
        <View style={styles.bidBox}>
          <Text style={styles.sectionTitle}>Afgiv dit bud</Text>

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

      {/* Budliste:
          - Ejer: kun når job er åbent
          - Provider: vis kun egne bud */}
      {((role === "owner" && P.status === "open") || role === "provider") && bids?.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{role === "owner" ? "Modtagne bud" : "Mine bud"}</Text>

          {bids
            .filter((b) => (role === "owner" ? true : String(b.provider_id) === String(uid)))
            .map((b) => (
              <View key={b.id} style={styles.bidItem}>
                <Text style={styles.bidPrice}>{DKK(b.price)}</Text>
                {!!b.message && <Text style={styles.bidMessage}>{b.message}</Text>}
              </View>
            ))}
        </View>
      )}
    </ScrollView>
  );
}
