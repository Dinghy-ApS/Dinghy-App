import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Image,
  KeyboardAvoidingView,
  ActionSheetIOS,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import Checkbox from "expo-checkbox";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";

import { supabase } from "../../../supabase";
import { getBoats } from "../../../services/boatsService";
import { getAvailableServices } from "../../../services/providersService";
import { updateServiceRequestAsOwner } from "../../../services/requestsService";

import RequestImage from "../../shared/requests/RequestImage";
import styles, { colors } from "../../../styles/boatowners/requests/editRequestStyles";

/* -----------------------------
   Date helpers
------------------------------ */
function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function isPastDay(d) {
  return startOfDay(d).getTime() < startOfDay(new Date()).getTime();
}
function normalizeBudgetInput(v) {
  const digits = String(v ?? "").replace(/\D+/g, "");
  return digits.replace(/^0+(?=\d)/, "");
}

/* -----------------------------
   Træ -> leaves
------------------------------ */
function flattenLeaves(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const n of nodes) {
    if (Array.isArray(n?.children) && n.children.length) {
      flattenLeaves(n.children, acc);
    } else if (n?.id && n?.name) {
      acc.push({ id: String(n.id), name: String(n.name) });
    }
  }
  return acc;
}

/* -----------------------------
   Upload helpers (samme som NewRequest)
------------------------------ */
const REQUESTS_BUCKET = "requests";
const MAX_MEDIA = 10;

function guessExtFromUri(uri, fallback = "jpg") {
  const clean = String(uri || "").split("?")[0];
  const ext = (clean.split(".").pop() || "").toLowerCase();
  if (!ext || ext.includes("/")) return fallback;
  if (ext === "jpeg") return "jpg";
  return ext;
}

function contentTypeFromExt(ext) {
  const e = (ext || "").toLowerCase();
  if (e === "jpg" || e === "jpeg") return "image/jpeg";
  if (e === "png") return "image/png";
  if (e === "webp") return "image/webp";
  if (e === "heic") return "image/heic";
  if (e === "mp4" || e === "m4v") return "video/mp4";
  if (e === "mov") return "video/quicktime";
  return "application/octet-stream";
}

function makeFilePath({ ownerId, requestId, ext }) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${ownerId}/${requestId}/${Date.now()}_${rand}.${ext}`;
}

/** Returnér { path, type } hvor path er STORAGE PATH */
async function uploadMediaToSupabase(asset, ownerId, requestId) {
  if (!asset?.uri) return null;
  if (!ownerId) throw new Error("Mangler ownerId til upload.");
  if (!requestId) throw new Error("Mangler requestId til upload.");

  const type = asset.type === "video" ? "video" : "image";
  const ext = guessExtFromUri(asset.uri, type === "video" ? "mp4" : "jpg");
  const contentType = contentTypeFromExt(ext);
  const filePath = makeFilePath({ ownerId, requestId, ext });

  const resp = await fetch(asset.uri);
  const arrayBuffer = await resp.arrayBuffer();

  const { error } = await supabase.storage.from(REQUESTS_BUCKET).upload(filePath, arrayBuffer, {
    contentType,
    upsert: false,
    cacheControl: "3600",
  });

  if (error) throw error;

  return { path: filePath, type };
}

function normalizePickedAssets(assets = []) {
  return (assets || [])
    .filter((a) => a?.uri)
    .map((a) => ({
      uri: a.uri,
      type: a.type === "video" ? "video" : "image",
      _local: true,
    }));
}

function prettyMediaLabel(item, index) {
  const typeLabel = item.type === "video" ? "Video" : "Billede";
  return `${typeLabel} ${index + 1}`;
}

function mapDeadlineTypeToUi(deadlineType) {
  const t = String(deadlineType || "").toLowerCase();
  if (!t || t.includes("fleks")) return "Fleksibel";
  if (t.includes("før")) return "Før Dato";
  return "På Dato";
}

function SectionHeader({ icon, title, open, onPress, subtitle }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.9} style={styles.sectionHead}>
      <View style={styles.sectionHeadLeft}>
        <View style={styles.sectionIconWrap}>
          <Ionicons name={icon} size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {!!subtitle && (
            <Text style={styles.sectionSubtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.sectionHeadRight}>
        <Text style={styles.sectionActionText}>{open ? "Skjul" : "Redigér"}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={styles._iconMuted.color} />
      </View>
    </TouchableOpacity>
  );
}

export default function EditRequestScreen({ navigation, route }) {
  const jobId = route?.params?.jobId;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [ownerId, setOwnerId] = useState(null);
  const [job, setJob] = useState(null);

  // sektion state
  const [openKey, setOpenKey] = useState(null);

  // data
  const [boats, setBoats] = useState([]);
  const [boatId, setBoatId] = useState("");

  const [catalog, setCatalog] = useState([]);
  const [serviceQuery, setServiceQuery] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [serviceName, setServiceName] = useState("");

  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("");

  const [selectedOption, setSelectedOption] = useState("Fleksibel"); // På Dato | Før Dato | Fleksibel
  const [date, setDate] = useState(() => startOfDay(new Date()));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const todayStartTs = startOfDay(new Date()).getTime();
  const minDate = useMemo(() => new Date(todayStartTs), [todayStartTs]);
  const formattedDateLong = useMemo(
    () =>
      date.toLocaleDateString("da-DK", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [date]
  );

  const [isSpecificTime, setIsSpecificTime] = useState(false);
  const [selectedTime, setSelectedTime] = useState("");

  const [picked, setPicked] = useState(null); // { lat, lng, label }
  const [address, setAddress] = useState("");

  // media (mix af eksisterende + lokale)
  // item: { type, path? (remote), uri? (local), _local? }
  const [mediaItems, setMediaItems] = useState([]);

  // MapPicker return (brug _pickedTs så samme koordinat stadig trigger)
  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;
  useEffect(() => {
    const pl = pickedLocation;
    if (pl?.lat && pl?.lng) {
      setPicked(pl);
      if (pl?.label) setAddress(pl.label);
      navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
    }
  }, [pickedTs, pickedLocation, navigation]);

  // Leaves
  const leaves = useMemo(() => {
    const raw = flattenLeaves(catalog);
    return raw.sort((a, b) => a.name.localeCompare(b.name, "da"));
  }, [catalog]);

  const filteredLeaves = useMemo(() => {
    const q = serviceQuery.trim().toLowerCase();
    if (!q) return leaves;
    return leaves.filter((l) => l.name.toLowerCase().includes(q) || l.id.toLowerCase().includes(q));
  }, [leaves, serviceQuery]);

  const toggleSection = useCallback((k) => {
    setOpenKey((cur) => (cur === k ? null : k));
  }, []);

  const fetchJob = useCallback(async (id) => {
    const { data, error } = await supabase
      .from("service_requests")
      .select("*")
      .eq("id", id)
      .single();

    if (error) throw error;
    return data;
  }, []);

  // Init load
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (!jobId) throw new Error("Mangler jobId.");

        const { data: uData, error: uErr } = await supabase.auth.getUser();
        if (uErr) throw uErr;

        const uid = uData?.user?.id ?? null;
        if (!uid) throw new Error("Ikke logget ind.");

        const [sr, boatsArr, servicesArr] = await Promise.all([
          fetchJob(jobId),
          getBoats(uid).catch(() => []),
          getAvailableServices().catch(() => []),
        ]);

        if (!alive) return;

        setOwnerId(uid);
        setJob(sr);

        const nextBoats = Array.isArray(boatsArr) ? boatsArr : [];
        setBoats(nextBoats);

        setCatalog(Array.isArray(servicesArr) ? servicesArr : []);

        // ✅ permission guard (owner + open + ikke tildelt/ikke startet)
        const status = String(sr?.status || "open").toLowerCase();
        const provider =
          sr?.accepted_provider_id ?? sr?.provider_id ?? null;

        const editable =
          String(sr?.owner_id) === String(uid) &&
          status === "open" &&
          !provider &&
          !sr?.accepted_at &&
          !sr?.started_at;

        if (!editable) {
          Alert.alert("Kan ikke redigeres", "Opgaven kan kun redigeres mens den er åben og før en mekaniker er valgt.");
          navigation.goBack();
          return;
        }

        // hydrate form fra række
        setBoatId(sr?.boat_id || (nextBoats[0]?.id ?? ""));

        setServiceType(sr?.service_type || sr?.payload?.service_type || "");
        setServiceName(sr?.service_name || sr?.payload?.service_name || "");

        setDescription(sr?.description ?? sr?.payload?.description ?? "");
        setBudget(sr?.budget != null ? String(sr.budget) : "");

        const uiDeadline = mapDeadlineTypeToUi(sr?.deadline_type ?? sr?.payload?.deadlineType);
        setSelectedOption(uiDeadline);

        const rawDate = sr?.deadline_at ?? sr?.payload?.deadline ?? null;
        if (rawDate) {
          const d = startOfDay(new Date(rawDate));
          if (!Number.isNaN(d.getTime())) setDate(isPastDay(d) ? startOfDay(new Date()) : d);
        }

        const st = sr?.specific_time ?? sr?.payload?.specificTime ?? "";
        setIsSpecificTime(Boolean(st));
        setSelectedTime(st ? String(st) : "");

        const loc = sr?.location ?? sr?.payload?.location ?? null;
        if (loc?.lat && loc?.lng) {
          setPicked({ lat: loc.lat, lng: loc.lng, label: loc.label || "" });
          setAddress(loc.label || "");
        }

        // media
        const existing = Array.isArray(sr?.media) ? sr.media : [];
        const normalizedExisting = existing
          .filter((m) => m?.path && (m?.type === "image" || m?.type === "video"))
          .map((m) => ({ type: m.type, path: m.path, _local: false }));

        // fallback: image_url hvis media er tomt
        const img = sr?.image_url;
        const fallback = !normalizedExisting.length && img ? [{ type: "image", path: img, _local: false }] : [];

        setMediaItems([...(normalizedExisting.length ? normalizedExisting : fallback)].slice(0, MAX_MEDIA));
      } catch (e) {
        console.error("EditRequest init fejl:", e);
        Alert.alert("Fejl", e?.message || "Kunne ikke indlæse opgaven.");
        navigation.goBack();
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [jobId, navigation, fetchJob]);

  /* ---------- Location ---------- */
  const geocodeAddress = useCallback(async () => {
    if (!address.trim()) return Alert.alert("Adresse mangler", "Skriv en adresse.");
    try {
      const res = await Location.geocodeAsync(address.trim());
      if (!res?.length) {
        return Alert.alert("Ikke fundet", "Kunne ikke finde adressen. Vælg på kortet i stedet.");
      }
      const { latitude, longitude } = res[0];
      setPicked({ lat: latitude, lng: longitude, label: address.trim() });
      Alert.alert("OK", "Placering sat ud fra adressen.");
    } catch {
      Alert.alert("Fejl", "Kunne ikke slå adressen op. Vælg på kortet.");
    }
  }, [address]);

  const openMap = useCallback(() => {
    const label = String(picked?.label || address || "").trim();
    const start =
      picked?.lat && picked?.lng ? { lat: picked.lat, lng: picked.lng, label } : undefined;

    navigation.navigate("MapPicker", {
      start,
      returnTo: route?.name,
      returnKey: route?.key,
      jobId,
    });
  }, [navigation, picked, address, route?.name, route?.key, jobId]);

  /* ---------- Media picking ---------- */
  const addAssets = useCallback((assets) => {
    const incoming = normalizePickedAssets(assets);
    if (!incoming.length) return;

    setMediaItems((prev) => {
      const merged = [...prev];
      for (const a of incoming) {
        const key = a.uri;
        const exists = merged.some((m) => (m.path ? m.path === key : m.uri === key));
        if (exists) continue;
        merged.push(a);
        if (merged.length >= MAX_MEDIA) break;
      }
      return merged;
    });
  }, []);

  const removeItem = useCallback((item) => {
    setMediaItems((prev) =>
      prev.filter((m) => {
        if (item.path) return m.path !== item.path;
        return m.uri !== item.uri;
      })
    );
  }, []);

  const pickMediaFromLibrary = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Tilladelse kræves", "Du skal give adgang til dine billeder/videoer");
      return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        allowsMultipleSelection: true,
        selectionLimit: MAX_MEDIA,
        quality: 0.7,
        base64: false,
        allowsEditing: false,
      });

      if (!result.canceled) addAssets(result.assets || []);
    } catch {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        quality: 0.7,
        base64: false,
        allowsEditing: false,
      });

      if (!result.canceled) addAssets(result.assets || []);
    }
  }, [addAssets]);

  const takePhoto = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Tilladelse kræves", "Du skal give adgang til kameraet");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
      base64: false,
    });

    if (!result.canceled) addAssets(result.assets || []);
  }, [addAssets]);

  const takeVideo = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Tilladelse kræves", "Du skal give adgang til kameraet");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      base64: false,
      videoMaxDuration: 30,
    });

    if (!result.canceled) addAssets(result.assets || []);
  }, [addAssets]);

  const openCameraMenu = useCallback(() => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Annuller", "Tag billede", "Tag video"],
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) takePhoto();
          if (buttonIndex === 2) takeVideo();
        }
      );
    } else {
      Alert.alert("Kamera", "Vælg hvad du vil tage", [
        { text: "Annuller", style: "cancel" },
        { text: "Tag billede", onPress: takePhoto },
        { text: "Tag video", onPress: takeVideo },
      ]);
    }
  }, [takePhoto, takeVideo]);

  /* ---------- Budget & date ---------- */
  const onChangeDate = (event, selectedDate) => {
    if (Platform.OS !== "ios") setShowDatePicker(false);

    if (!selectedDate) return;

    const next = startOfDay(selectedDate);
    const today = startOfDay(new Date());
    if (next.getTime() < today.getTime()) {
      setDate(today);
      Alert.alert("Ugyldig dato", "Du kan ikke vælge en dato der er gået. Vælg i dag eller en fremtidig dato.");
      return;
    }

    setDate(next);
  };

  const canSave = useMemo(() => {
    return Boolean(boatId && serviceType && picked?.lat && picked?.lng && String(budget || "").trim());
  }, [boatId, serviceType, picked, budget]);

  /* ---------- Save ---------- */
  const onSave = useCallback(async () => {
    if (!jobId || !ownerId) return;
    if (!canSave) {
      Alert.alert("Manglende info", "Tjek at placering, service, båd og budget er udfyldt.");
      return;
    }

    try {
      setSubmitting(true);

      if (selectedOption !== "Fleksibel" && isPastDay(date)) {
        Alert.alert("Ugyldig dato", "Du kan ikke gemme en dato der er gået. Vælg i dag eller en fremtidig dato.");
        return;
      }

      const budgetInt = Number.parseInt(String(budget), 10);
      const normalizedBudget = Number.isFinite(budgetInt) ? budgetInt : null;

      const deadlineISO = selectedOption === "Fleksibel" ? null : startOfDay(date).toISOString();

      const location = {
        lat: picked.lat,
        lng: picked.lng,
        label: picked.label || address || "",
        geohash: geohashForLocation([picked.lat, picked.lng]),
      };

      // 1) upload nye assets
      const existing = mediaItems.filter((m) => !m._local && m.path);
      const localOnes = mediaItems.filter((m) => m._local && m.uri);

      let uploaded = [];
      if (localOnes.length) {
        for (const a of localOnes.slice(0, MAX_MEDIA)) {
          const up = await uploadMediaToSupabase(a, ownerId, jobId);
          if (up?.path) uploaded.push(up);
        }
      }

      const nextMedia = [
        ...existing.map((m) => ({ path: m.path, type: m.type })),
        ...uploaded,
      ].slice(0, MAX_MEDIA);

      const firstImagePath = nextMedia.find((x) => x.type === "image")?.path ?? null;

      // 2) update row
      await updateServiceRequestAsOwner({
        jobId,
        ownerId,
        patch: {
          boat_id: boatId,
          service_type: serviceType,
          service_name: serviceName || null,
          description: String(description || "").trim(),
          budget: normalizedBudget,
          deadline_type: selectedOption,
          deadline_at: deadlineISO,
          specific_time: isSpecificTime ? (selectedTime || null) : null,
          location,
          media: nextMedia,
          image_url: firstImagePath,
        },
      });

      // 3) tilbage til JobDetail + flash
      navigation.navigate({
        name: "JobDetail",
        params: { jobId, viewAs: "owner", flash: "Opgave opdateret" },
        merge: true,
      });
    } catch (e) {
      console.error("EditRequest save fejl:", e);
      Alert.alert("Fejl", e?.message || "Kunne ikke gemme ændringer.");
    } finally {
      setSubmitting(false);
    }
  }, [
    jobId,
    ownerId,
    canSave,
    budget,
    selectedOption,
    date,
    picked,
    address,
    mediaItems,
    boatId,
    serviceType,
    serviceName,
    description,
    isSpecificTime,
    selectedTime,
    navigation,
  ]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.centerText}>Indlæser…</Text>
      </View>
    );
  }

  const boatName = boats.find((b) => String(b.id) === String(boatId))?.name || "—";
  const locLabel = picked?.label || "—";
  const serviceLabel = serviceName || serviceType || "—";

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 84 : 0}
    >
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.topBtn} activeOpacity={0.9}>
          <Ionicons name="arrow-back" size={18} color={styles._iconText.color} />
        </TouchableOpacity>

        <Text style={styles.topTitle} numberOfLines={1}>
          Redigér opgave
        </Text>

        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Ionicons name="information-circle-outline" size={18} color={styles._iconPrimary.color} />
            <Text style={styles.infoText}>
              Du kan redigere din opgave indtil en mekaniker er valgt.
            </Text>
          </View>
        </View>

        {/* Placering */}
        <View style={styles.card}>
          <SectionHeader
            icon="location-outline"
            title="Placering"
            open={openKey === "loc"}
            onPress={() => toggleSection("loc")}
            subtitle={locLabel}
          />
          {openKey === "loc" ? (
            <View style={styles.cardBody}>
              <Text style={styles.label}>Adresse</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
                <TextInput
                  value={address}
                  onChangeText={setAddress}
                  placeholder="Fx Svanemøllehavnen, København"
                  style={styles.input}
                />
              </View>

              <View style={styles.row2}>
                <TouchableOpacity onPress={geocodeAddress} style={[styles.btn, styles.btnOutline]} activeOpacity={0.9}>
                  <View style={styles.btnRow}>
                    <Ionicons name="pin-outline" size={18} color={styles._iconPrimary.color} />
                    <Text style={styles.btnOutlineText}>Brug adressen</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity onPress={openMap} style={[styles.btn, styles.btnPrimary]} activeOpacity={0.9}>
                  <View style={styles.btnRow}>
                    <Ionicons name="map-outline" size={18} color={styles._iconOnPrimary.color} />
                    <Text style={styles.btnPrimaryText}>{picked ? "Redigér på kort" : "Vælg på kort"}</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {picked?.label ? (
                <View style={styles.pickedRow}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                  <Text style={styles.pickedText} numberOfLines={2}>
                    Valgt: {picked.label}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Båd */}
        <View style={styles.card}>
          <SectionHeader
            icon="boat-outline"
            title="Båd"
            open={openKey === "boat"}
            onPress={() => toggleSection("boat")}
            subtitle={boatName}
          />
          {openKey === "boat" ? (
            <View style={styles.cardBody}>
              <View style={styles.grid}>
                {boats.map((b) => {
                  const active = String(boatId) === String(b.id);
                  return (
                    <TouchableOpacity
                      key={b.id}
                      onPress={() => setBoatId(b.id)}
                      activeOpacity={0.9}
                      style={[styles.pill, active && styles.pillActive]}
                    >
                      <Ionicons
                        name={active ? "boat" : "boat-outline"}
                        size={16}
                        color={active ? styles._iconOnPrimary.color : styles._iconPrimary.color}
                      />
                      <Text style={[styles.pillText, active && styles.pillTextActive]} numberOfLines={1}>
                        {b.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>

        {/* Service */}
        <View style={styles.card}>
          <SectionHeader
            icon="construct-outline"
            title="Service"
            open={openKey === "service"}
            onPress={() => toggleSection("service")}
            subtitle={serviceLabel}
          />
          {openKey === "service" ? (
            <View style={styles.cardBody}>
              <View style={styles.inputWrap}>
                <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
                <TextInput
                  value={serviceQuery}
                  onChangeText={setServiceQuery}
                  placeholder="Søg fx 'motor', 'polering'…"
                  style={styles.input}
                  returnKeyType="search"
                />
              </View>

              <View style={styles.grid}>
                {(filteredLeaves.length ? filteredLeaves : leaves).slice(0, 80).map((leaf) => {
                  const active = serviceType === leaf.id;
                  return (
                    <TouchableOpacity
                      key={leaf.id}
                      onPress={() => {
                        setServiceType(leaf.id);
                        setServiceName(leaf.name);
                      }}
                      activeOpacity={0.9}
                      style={[styles.pill, active && styles.pillActive]}
                    >
                      <Ionicons
                        name={active ? "checkmark-circle" : "ellipse-outline"}
                        size={16}
                        color={active ? styles._iconOnPrimary.color : styles._iconMuted.color}
                      />
                      <Text style={[styles.pillText, active && styles.pillTextActive]} numberOfLines={1}>
                        {leaf.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {!!serviceType ? (
                <View style={styles.selectedRow}>
                  <Ionicons name="checkmark" size={16} color={styles._iconOnPrimary.color} />
                  <Text style={styles.selectedText} numberOfLines={1}>
                    Valgt: {serviceName || serviceType}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Budget & tid */}
        <View style={styles.card}>
          <SectionHeader
            icon="cash-outline"
            title="Budget & tid"
            open={openKey === "budget"}
            onPress={() => toggleSection("budget")}
            subtitle={`${budget ? `${Number(budget).toLocaleString("da-DK")} kr.` : "—"} • ${
              selectedOption === "Fleksibel" ? "Fleksibel" : `${selectedOption} ${date.toLocaleDateString("da-DK")}`
            }${isSpecificTime && selectedTime ? ` • ${selectedTime}` : ""}`}
          />
          {openKey === "budget" ? (
            <View style={styles.cardBody}>
              <Text style={styles.label}>Budget (DKK)</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="cash-outline" size={18} color={styles._iconMuted.color} />
                <TextInput
                  value={budget}
                  onChangeText={(v) => setBudget(normalizeBudgetInput(v))}
                  keyboardType="number-pad"
                  placeholder="Indtast budget"
                  style={styles.input}
                />
              </View>

              <Text style={[styles.label, { marginTop: 10 }]}>Hvornår skal det ordnes?</Text>
              <View style={styles.row3}>
                {["På Dato", "Før Dato", "Fleksibel"].map((opt) => {
                  const active = selectedOption === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      onPress={() => {
                        setSelectedOption(opt);
                        if (opt !== "Fleksibel" && isPastDay(date)) setDate(startOfDay(new Date()));
                        setShowDatePicker(false);
                      }}
                      activeOpacity={0.9}
                      style={[styles.optBtn, active && styles.optBtnActive]}
                    >
                      <Text style={[styles.optText, active && styles.optTextActive]}>{opt}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {selectedOption !== "Fleksibel" && (
                <View style={styles.dateCard}>
                  <View style={styles.dateCardTop}>
                    <View style={styles.dateCardLabelRow}>
                      <Ionicons name="calendar-outline" size={16} color={styles._iconPrimary.color} />
                      <Text style={styles.dateCardLabel}>
                        {selectedOption === "Før Dato" ? "Seneste dato" : "Valgt dato"}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={styles.dateCardButton}
                      onPress={() => {
                        if (isPastDay(date)) setDate(startOfDay(new Date()));
                        setShowDatePicker((prev) => !prev);
                      }}
                      activeOpacity={0.9}
                    >
                      <Ionicons name="create-outline" size={14} color={styles._iconOnPrimary.color} />
                      <Text style={styles.dateCardButtonText}>
                        {showDatePicker ? "Luk kalender" : "Skift dato"}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.dateCardValue}>{formattedDateLong}</Text>
                  <Text style={styles.dateCardHint}>
                    {selectedOption === "Før Dato"
                      ? "Mekanikeren skal kunne nå opgaven inden denne dato."
                      : "Datoen angiver, hvornår opgaven helst skal udføres."}
                  </Text>
                </View>
              )}

              {showDatePicker && (
                <View style={styles.datePickerWrap}>
                  <DateTimePicker
                    value={isPastDay(date) ? minDate : date}
                    mode="date"
                    display={Platform.OS === "ios" ? "inline" : "default"}
                    onChange={onChangeDate}
                    minimumDate={minDate}
                  />
                </View>
              )}

              <View style={styles.checkboxRow}>
                <Checkbox value={isSpecificTime} onValueChange={setIsSpecificTime} color={colors.primary} />
                <Text style={styles.checkboxText}>Det skal være et specifikt tidsrum</Text>
              </View>

              {isSpecificTime ? (
                <View style={styles.timeGrid}>
                  {[
                    { label: "Morgen", sub: "Før 10", icon: "sunny-outline" },
                    { label: "Middag", sub: "10-14", icon: "partly-sunny-outline" },
                    { label: "Eftermiddag", sub: "14-18", icon: "cloud-outline" },
                    { label: "Aften", sub: "Efter 18", icon: "moon-outline" },
                  ].map((t) => {
                    const active = selectedTime === t.label;
                    return (
                      <TouchableOpacity
                        key={t.label}
                        onPress={() => setSelectedTime(t.label)}
                        activeOpacity={0.9}
                        style={[styles.timeBtn, active && styles.timeBtnActive]}
                      >
                        <Ionicons name={t.icon} size={18} color={active ? colors.primary : styles._iconMuted.color} />
                        <Text style={[styles.timeLabel, active && styles.timeLabelActive]}>{t.label}</Text>
                        <Text style={styles.timeSub}>{t.sub}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Beskrivelse */}
        <View style={styles.card}>
          <SectionHeader
            icon="document-text-outline"
            title="Beskrivelse"
            open={openKey === "desc"}
            onPress={() => toggleSection("desc")}
            subtitle={description ? description : "—"}
          />
          {openKey === "desc" ? (
            <View style={styles.cardBody}>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Beskriv opgaven"
                multiline
                style={[styles.textArea]}
              />
            </View>
          ) : null}
        </View>

        {/* Medier */}
        <View style={styles.card}>
          <SectionHeader
            icon="images-outline"
            title="Billeder & video"
            open={openKey === "media"}
            onPress={() => toggleSection("media")}
            subtitle={`${mediaItems.length} vedhæftning(er)`}
          />
          {openKey === "media" ? (
            <View style={styles.cardBody}>
              <View style={styles.row2}>
                <TouchableOpacity onPress={pickMediaFromLibrary} style={[styles.btn, styles.btnOutline]} activeOpacity={0.9}>
                  <View style={styles.btnRow}>
                    <Ionicons name="image-outline" size={18} color={styles._iconPrimary.color} />
                    <Text style={styles.btnOutlineText}>Fra galleri</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity onPress={openCameraMenu} style={[styles.btn, styles.btnOutline]} activeOpacity={0.9}>
                  <View style={styles.btnRow}>
                    <Ionicons name="camera-outline" size={18} color={styles._iconPrimary.color} />
                    <Text style={styles.btnOutlineText}>Kamera</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {!!mediaItems.length ? (
                <View style={styles.attachWrap}>
                  {mediaItems.map((m, idx) => {
                    const key = m.path || m.uri || String(idx);
                    return (
                      <View key={key} style={styles.attachRow}>
                        {m.type === "image" ? (
                          m._local ? (
                            <Image source={{ uri: m.uri }} style={styles.thumb} />
                          ) : (
                            <RequestImage
                              value={m.path}
                              imageStyle={styles.thumb}
                              placeholderStyle={styles.thumbPlaceholder}
                              placeholderText="HarborHub"
                            />
                          )
                        ) : (
                          <View style={styles.thumbVideo}>
                            <Ionicons name="videocam" size={22} color={styles._iconPrimary.color} />
                            <Text style={styles.videoText}>VIDEO</Text>
                          </View>
                        )}

                        <View style={{ flex: 1 }}>
                          <Text style={styles.attachTitle}>{prettyMediaLabel(m, idx)}</Text>
                          <Text style={styles.attachSub}>{m._local ? "Klar til upload" : "Eksisterende"}</Text>
                        </View>

                        <TouchableOpacity onPress={() => removeItem(m)} activeOpacity={0.85}>
                          <Text style={styles.removeText}>Fjern</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={styles.mutedText}>Ingen vedhæftninger.</Text>
              )}
            </View>
          ) : null}
        </View>

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Sticky Save */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomLeft}>
          <Text style={styles.bottomTitle}>Klar?</Text>
          <Text style={styles.bottomSub} numberOfLines={1}>
            {boatName} • {serviceLabel}
          </Text>
        </View>

        <TouchableOpacity
          onPress={onSave}
          disabled={!canSave || submitting}
          activeOpacity={0.9}
          style={[styles.saveBtn, (!canSave || submitting) && styles.saveBtnDisabled]}
        >
          <View style={styles.btnRow}>
            <Ionicons name="checkmark-circle-outline" size={18} color={styles._iconOnPrimary.color} />
            <Text style={styles.saveBtnText}>{submitting ? "Gemmer…" : "Gem ændringer"}</Text>
          </View>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
