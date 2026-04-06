import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Image,
  KeyboardAvoidingView,
  ActionSheetIOS,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import Slider from "@react-native-community/slider";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";

import { supabase } from "../../../supabase";
import { useQuery } from "@tanstack/react-query";
import { getBoats } from "../../../services/boatsService";
import { getAvailableServices } from "../../../services/providersService";
import { useSessionUserId } from "../../../stores/useSessionStore";
import { updateServiceRequestAsOwner } from "../../../services/requestsService";
import { searchAddressSuggestions } from "../../../services/maps/addressAutocomplete";
import { resolveCanonicalCategoryFields } from "../../../services/categories";

import RequestImage from "../../shared/requests/RequestImage";
import AppAlert from "../../shared/AppAlert";
import useAppAlert from "../../../hooks/useAppAlert";
import DinghyAlert from "../../../services/DinghyAlert";
import {
  TRANSPORT_MODES,
  getTransportModeDisplayLabel,
  normalizeTransportMode,
  ownerTransports,
} from "../../../constants/transportModes";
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
const DISTANCE_PRESETS = [10, 30, 50, 100];
const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;

function toFiniteOrNull(v) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function toPositiveIntOrNull(v) {
  const n = Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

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

function buildTransportStateFromRequest(request) {
  const payload = request?.payload && typeof request.payload === "object" ? request.payload : {};
  const distanceRaw = toPositiveIntOrNull(
    request?.owner_delivery_distance_km ??
      request?.ownerDeliveryDistanceKm ??
      payload?.owner_delivery_distance_km ??
      payload?.ownerDeliveryDistanceKm
  );
  const ownerDeliversBoat = Boolean(
    request?.owner_delivers_boat ??
      request?.ownerDeliversBoat ??
      payload?.owner_delivers_boat ??
      payload?.ownerDeliversBoat ??
      (distanceRaw && distanceRaw > 0)
  );

  return {
    transportMode: normalizeTransportMode(
      request?.transport_mode ??
        payload?.transport_mode ??
        payload?.transportMode ??
        (ownerDeliversBoat ? TRANSPORT_MODES.DROPOFF : TRANSPORT_MODES.PICKUP)
    ),
    deliveryDistanceKm: distanceRaw ?? 30,
  };
}

function buildSelectedServicesFromRequest(request, availableLeaves = []) {
  const payload = request?.payload && typeof request.payload === "object" ? request.payload : {};
  const leafNameById = new Map(availableLeaves.map((leaf) => [String(leaf.id), String(leaf.name)]));
  const leafByName = new Map(availableLeaves.map((leaf) => [String(leaf.name).trim().toLowerCase(), leaf]));
  const canonicalFields = resolveCanonicalCategoryFields({
    categoryKey: request?.category_key ?? payload?.category_key ?? payload?.categoryKey,
    serviceType: request?.service_type ?? payload?.service_type ?? payload?.serviceType,
    categoryRoot: request?.category_root ?? payload?.category_root ?? payload?.categoryRoot,
  });

  const selected = [];
  const seen = new Set();

  const pushService = (idValue, nameValue) => {
    const id = String(idValue || "").trim();
    const name = String(nameValue || "").trim();
    const fallbackName = id ? leafNameById.get(id) || id : "";
    const matchedByName = !id && name ? leafByName.get(name.toLowerCase()) : null;

    const nextId = id || String(matchedByName?.id || "").trim();
    const nextName = name || String(matchedByName?.name || fallbackName || "").trim();

    if (!nextId || !nextName || seen.has(nextId)) return;
    seen.add(nextId);
    selected.push({ id: nextId, name: nextName });
  };

  if (Array.isArray(payload.services) && payload.services.length) {
    payload.services.forEach((service) => pushService(service?.id, service?.name));
  }

  if (!selected.length && Array.isArray(payload.service_types) && payload.service_types.length) {
    const names = Array.isArray(payload.service_names) ? payload.service_names : [];
    payload.service_types.forEach((serviceId, index) => pushService(serviceId, names[index]));
  }

  if (!selected.length && Array.isArray(payload.service_names) && payload.service_names.length) {
    payload.service_names.forEach((name) => pushService("", name));
  }

  if (!selected.length) {
    const singularId = canonicalFields.categoryKey ?? request?.service_type ?? payload.service_type ?? "";
    const singularName = String(request?.service_name ?? payload.service_name ?? "").trim();

    if (singularName.includes(",")) {
      singularName
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((name, index) => pushService(index === 0 ? singularId : "", name));
    } else {
      pushService(singularId, singularName);
    }
  }

  return selected.slice(0, 1);
}

function compactAddressLabel(raw) {
  const parts = String(raw || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return raw || "";

  const unique = [];
  const seen = new Set();
  for (const p of parts) {
    const key = p.toLowerCase();
    if (!seen.has(key)) { seen.add(key); unique.push(p); }
  }

  const street = unique[0] || "";
  const rest = unique.slice(1);
  const postalIdx = rest.findIndex((p) => /^\d{4}/.test(p));
  const postalCity = postalIdx >= 0 ? rest.slice(postalIdx, postalIdx + 2).join(" ") : "";
  if (street && postalCity) return `${street}, ${postalCity}`;
  return unique.slice(0, 3).join(", ");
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
  const { alertProps, showAlert, showConfirm } = useAppAlert();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const ownerId = useSessionUserId();
  const [job, setJob] = useState(null);

  // sektion state
  const [openKey, setOpenKey] = useState(null);
  const [boatSelectorOpen, setBoatSelectorOpen] = useState(false);

  // data
  const { data: boats = [] } = useQuery({
    queryKey: ["ownerBoats", ownerId],
    queryFn: () => getBoats(ownerId),
    enabled: !!ownerId,
    staleTime: 5 * 60 * 1000,
  });
  const [boatId, setBoatId] = useState("");

  const [catalog, setCatalog] = useState([]);
  const [serviceQuery, setServiceQuery] = useState("");
  const [selectedServices, setSelectedServices] = useState([]);
  const [requestTitle, setRequestTitle] = useState("");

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

  const [picked, setPicked] = useState(null); // { lat, lng, label }
  const [address, setAddress] = useState("");
  const [addressInputFocused, setAddressInputFocused] = useState(false);
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [addressSuggestLoading, setAddressSuggestLoading] = useState(false);
  const [addressSuggestError, setAddressSuggestError] = useState("");
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const addressInputRef = useRef(null);
  const [transportMode, setTransportMode] = useState(TRANSPORT_MODES.PICKUP);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState(30);

  // media (mix af eksisterende + lokale)
  // item: { type, path? (remote), uri? (local), _local? }
  const [mediaItems, setMediaItems] = useState([]);
  const addressSuggestReqRef = useRef(0);
  const suppressAddressSuggestRef = useRef(false);

  // MapPicker return (brug _pickedTs så samme koordinat stadig trigger)
  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;
  useEffect(() => {
    const pl = pickedLocation;
    const lat = toFiniteOrNull(pl?.lat);
    const lng = toFiniteOrNull(pl?.lng);
    if (lat != null && lng != null) {
      const label = String(pl?.label || "").trim();
      addressSuggestReqRef.current += 1;
      suppressAddressSuggestRef.current = true;
      setPicked({ lat, lng, label });
      setAddress(compactAddressLabel(label) || label);
      setAddressSuggestions([]);
      setAddressSuggestError("");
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

  const selectedServiceIds = useMemo(
    () => new Set(selectedServices.map((service) => String(service.id))),
    [selectedServices]
  );

  const selectedServiceNames = useMemo(
    () =>
      selectedServices
        .map((service) => String(service.name || "").trim())
        .filter(Boolean),
    [selectedServices]
  );

  const deliveryDistanceValue = useMemo(() => toPositiveIntOrNull(deliveryDistanceKm), [deliveryDistanceKm]);

  const onPickService = useCallback((leaf) => {
    const leafId = String(leaf?.id || "").trim();
    const leafName = String(leaf?.name || leafId).trim();
    if (!leafId) return;

    setSelectedServices([{ id: leafId, name: leafName }]);
  }, []);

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

  // Fallback: hvis jobbet ikke har en boat_id, vælg første båd fra listen
  useEffect(() => {
    if (boatId || !boats.length || !job) return;
    setBoatId(boats[0].id);
  }, [boats, boatId, job]);

  // Init load
  useEffect(() => {
    if (!ownerId) return; // vent på session

    let alive = true;

    (async () => {
      try {
        if (!jobId) throw new Error("Mangler jobId.");

        const [sr, servicesArr] = await Promise.all([
          fetchJob(jobId),
          getAvailableServices().catch(() => []),
        ]);

        if (!alive) return;

        setJob(sr);

        const nextCatalog = Array.isArray(servicesArr) ? servicesArr : [];
        const serviceLeaves = flattenLeaves(nextCatalog);
        setCatalog(nextCatalog);

        // ✅ permission guard (owner + open + ikke tildelt/ikke startet)
        const status = String(sr?.status || "open").toLowerCase();
        const provider =
          sr?.accepted_provider_id ?? sr?.provider_id ?? null;

        const editable =
          String(sr?.owner_id) === String(ownerId) &&
          status === "open" &&
          !provider &&
          !sr?.accepted_at &&
          !sr?.started_at;

        if (!editable) {
          DinghyAlert.show("Kan ikke redigeres", "Opgaven kan kun redigeres mens den er åben og før en mekaniker er valgt.", { type: "info" });
          navigation.goBack();
          return;
        }

        // hydrate form fra række
        setBoatId(sr?.boat_id || "");

        setRequestTitle(sr?.title ?? sr?.payload?.title ?? "");
        setSelectedServices(buildSelectedServicesFromRequest(sr, serviceLeaves));

        setDescription(sr?.description ?? sr?.payload?.description ?? "");
        setBudget(sr?.budget != null ? String(sr.budget) : "");

        const uiDeadline = mapDeadlineTypeToUi(sr?.deadline_type ?? sr?.payload?.deadlineType);
        setSelectedOption(uiDeadline);

        const rawDate = sr?.deadline_at ?? sr?.payload?.deadline ?? null;
        if (rawDate) {
          const d = startOfDay(new Date(rawDate));
          if (!Number.isNaN(d.getTime())) setDate(isPastDay(d) ? startOfDay(new Date()) : d);
        }

        const loc = sr?.location ?? sr?.payload?.location ?? null;
        const lat = toFiniteOrNull(loc?.lat);
        const lng = toFiniteOrNull(loc?.lng);
        if (lat != null && lng != null) {
          const label = String(loc?.label || "").trim();
          addressSuggestReqRef.current += 1;
          suppressAddressSuggestRef.current = true;
          setPicked({ lat, lng, label });
          setAddress(compactAddressLabel(label) || label);
          setAddressSuggestions([]);
          setAddressSuggestError("");
        }

        const transportState = buildTransportStateFromRequest(sr);
        setTransportMode(transportState.transportMode);
        setDeliveryDistanceKm(transportState.deliveryDistanceKm);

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
        DinghyAlert.show("Fejl", e?.message || "Kunne ikke indlæse opgaven.", { type: "danger" });
        navigation.goBack();
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [jobId, ownerId, navigation, fetchJob]);

  /* ---------- Location ---------- */
  const applyAddressSuggestion = useCallback((suggestion) => {
    const lat = toFiniteOrNull(suggestion?.lat);
    const lng = toFiniteOrNull(suggestion?.lng);
    if (lat == null || lng == null) return false;

    const rawLabel = String(suggestion?.label || "").trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    const label = rawLabel;
    const displayLabel = compactAddressLabel(rawLabel) || rawLabel;
    addressSuggestReqRef.current += 1;
    suppressAddressSuggestRef.current = true;
    setAddress(displayLabel);
    setPicked({ lat, lng, label });
    setAddressSuggestions([]);
    setAddressSuggestError("");
    addressInputRef.current?.blur();
    return true;
  }, []);

  const onChangeAddress = useCallback(
    (text) => {
      const next = String(text || "");
      setAddress(next);
      setAddressSuggestError("");

      const currentLabel = String(picked?.label || "").trim();
      if (picked && next.trim() !== currentLabel) {
        setPicked(null);
      }

      if (!next.trim()) {
        addressSuggestReqRef.current += 1;
        setAddressSuggestions([]);
      }
    },
    [picked]
  );

  useEffect(() => {
    const query = String(address || "").trim();

    if (suppressAddressSuggestRef.current) {
      suppressAddressSuggestRef.current = false;
      return;
    }

    if (query.length < ADDRESS_SUGGEST_MIN_QUERY) {
      addressSuggestReqRef.current += 1;
      setAddressSuggestions([]);
      setAddressSuggestLoading(false);
      setAddressSuggestError("");
      return;
    }

    const reqId = addressSuggestReqRef.current + 1;
    addressSuggestReqRef.current = reqId;
    setAddressSuggestLoading(true);
    setAddressSuggestError("");

    const timer = setTimeout(async () => {
      try {
        const results = await searchAddressSuggestions(query, { limit: 6, preferDenmark: true });
        if (addressSuggestReqRef.current !== reqId) return;
        setAddressSuggestions(results);
      } catch (error) {
        if (addressSuggestReqRef.current !== reqId) return;
        setAddressSuggestions([]);
        setAddressSuggestError("Kunne ikke hente adresseforslag lige nu.");
      } finally {
        if (addressSuggestReqRef.current === reqId) {
          setAddressSuggestLoading(false);
        }
      }
    }, ADDRESS_SUGGEST_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [address]);

  const geocodeAddress = useCallback(async () => {
    const query = String(address || "").trim();
    if (!query) return showAlert("Adresse mangler", "Skriv en adresse her, eller vælg på kortet.", { type: "warning" });

    const queryLower = query.toLowerCase();
    const exact = addressSuggestions.find((suggestion) => {
      const label = String(suggestion?.label || "").trim().toLowerCase();
      const shortLabel = String(suggestion?.shortLabel || "").trim().toLowerCase();
      return label === queryLower || shortLabel === queryLower;
    });

    setResolvingAddress(true);
    try {
      if (exact && applyAddressSuggestion(exact)) {
        return;
      }

      const best = await searchAddressSuggestions(query, { limit: 1, preferDenmark: true });
      if (best[0] && applyAddressSuggestion(best[0])) {
        return;
      }

      const res = await Location.geocodeAsync(query);
      if (!res?.length) {
        return showAlert("Ikke fundet", "Kunne ikke finde adressen. Vælg placeringen direkte på kortet.", { type: "warning" });
      }
      const { latitude, longitude } = res[0];
      applyAddressSuggestion({ lat: latitude, lng: longitude, label: query });
    } catch {
      showAlert("Fejl", "Kunne ikke slå adressen op. Vælg på kortet.", { type: "danger" });
    } finally {
      setResolvingAddress(false);
    }
  }, [address, addressSuggestions, applyAddressSuggestion]);

  const openMap = useCallback(() => {
    const label = String(picked?.label || address || "").trim();
    const lat = toFiniteOrNull(picked?.lat);
    const lng = toFiniteOrNull(picked?.lng);
    const start = lat != null && lng != null ? { lat, lng, label } : undefined;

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
      showAlert("Tilladelse kræves", "Du skal give adgang til dine billeder og videoer i indstillinger.", { type: "warning" });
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
      showAlert("Tilladelse kræves", "Giv adgang til kameraet i indstillinger.", { type: "warning" });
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
      showAlert("Tilladelse kræves", "Giv adgang til kameraet i indstillinger.", { type: "warning" });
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
      DinghyAlert.custom({ title: "Kamera", message: "Vælg hvad du vil tage", actions: [{ label: "Annuller", style: "cancel", onPress: () => {} }, { label: "Tag billede", style: "primary", onPress: takePhoto }, { label: "Tag video", style: "primary", onPress: takeVideo }] });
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
      showAlert("Ugyldig dato", "Du kan ikke vælge en dato der er gået. Vælg i dag eller en fremtidig dato.", { type: "warning" });
      return;
    }

    setDate(next);
  };

  const canSave = useMemo(() => {
    const hasCoords = toFiniteOrNull(picked?.lat) != null && toFiniteOrNull(picked?.lng) != null;
    return Boolean(boatId && selectedServices.length > 0 && hasCoords);
  }, [boatId, selectedServices, picked]);

  /* ---------- Save ---------- */
  const onSave = useCallback(async () => {
    if (!jobId || !ownerId) return;
    if (!canSave) {
      showAlert("Manglende info", "Tjek at placering, service og båd er udfyldt.", { type: "warning" });
      return;
    }

    if (ownerTransports(transportMode) && !deliveryDistanceValue) {
      showAlert("Manglende info", "Angiv hvor langt du maksimalt vil aflevere båden.", { type: "warning" });
      return;
    }

    try {
      setSubmitting(true);

      if (selectedOption !== "Fleksibel" && isPastDay(date)) {
        showAlert("Ugyldig dato", "Vælg en dato i dag eller fremover under Deadline.", { type: "warning" });
        return;
      }

      const budgetInt = Number.parseInt(String(budget), 10);
      const normalizedBudget = Number.isFinite(budgetInt) ? budgetInt : null;

      const deadlineISO = selectedOption === "Fleksibel" ? null : startOfDay(date).toISOString();
      const primaryService = selectedServices[0] || null;
      const categoryFields = resolveCanonicalCategoryFields({
        categoryKey: primaryService?.id,
        serviceType: primaryService?.id,
      });
      const requestServiceName = String(requestTitle || "").trim() || primaryService?.name || null;
      const currentPayload = job?.payload && typeof job.payload === "object" ? job.payload : {};
      const ownerDeliversBoat = ownerTransports(transportMode);
      const ownerDeliveryDistanceKm = ownerDeliversBoat ? deliveryDistanceValue : null;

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
          title: String(requestTitle || "").trim() || null,
          category_key: categoryFields.categoryKey,
          category_root: categoryFields.categoryRoot,
          service_type: categoryFields.serviceType ?? "",
          service_name: requestServiceName,
          description: String(description || "").trim(),
          budget: normalizedBudget,
          deadline_type: selectedOption,
          deadline_at: deadlineISO,
          location,
          owner_delivers_boat: ownerDeliversBoat,
          owner_delivery_distance_km: ownerDeliveryDistanceKm,
          media: nextMedia,
          image_url: firstImagePath,
          payload: {
            ...currentPayload,
            category_key: categoryFields.categoryKey,
            category_root: categoryFields.categoryRoot,
            service_types: categoryFields.categoryKey ? [categoryFields.categoryKey] : [],
            service_names: requestServiceName ? [requestServiceName] : [],
            services: primaryService
              ? [
                  {
                    id: categoryFields.categoryKey,
                    name: primaryService.name,
                  },
                ]
              : [],
            transport_mode: transportMode,
            owner_delivers_boat: ownerDeliversBoat,
            owner_delivery_distance_km: ownerDeliveryDistanceKm,
          },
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
      showAlert("Kunne ikke gemme", e?.message || "Noget gik galt. Prøv igen.", { type: "danger" });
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
    job,
    boatId,
    requestTitle,
    selectedServices,
    selectedServiceNames,
    transportMode,
    deliveryDistanceValue,
    description,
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
  const locLabel = picked?.label ? compactAddressLabel(picked.label) : "—";
  const serviceLabel = selectedServiceNames.join(", ") || "—";
  const transportLabel = getTransportModeDisplayLabel(transportMode, {
    ownerDeliveryDistanceKm: deliveryDistanceValue,
  });
  const bottomSummary = requestTitle?.trim() || `${boatName} • ${serviceLabel}`;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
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
          <Ionicons name="information-circle-outline" size={20} color="#2563EB" />
          <Text style={styles.infoText}>
            Du kan redigere din opgave, indtil en mekaniker er valgt.
          </Text>
        </View>

        {/* Titel */}
        <View style={styles.card}>
          <SectionHeader
            icon="create-outline"
            title="Titel"
            open={openKey === "title"}
            onPress={() => toggleSection("title")}
            subtitle={requestTitle?.trim() || "—"}
          />
          {openKey === "title" ? (
            <View style={styles.cardBody}>
              <Text style={styles.label}>Opgavens titel</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="create-outline" size={18} color={styles._iconMuted.color} />
                <TextInput
                  value={requestTitle}
                  onChangeText={setRequestTitle}
                  placeholder="Fx Klargøring til sæsonstart"
                  style={styles.input}
                  returnKeyType="done"
                />
              </View>
            </View>
          ) : null}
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
              <View style={styles.addressInputWrap}>
                <View style={styles.addressInputRow}>
                  <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
                  <TextInput
                    ref={addressInputRef}
                    value={address}
                    onChangeText={onChangeAddress}
                    placeholder="Fx Svanemøllehavnen, København"
                    style={styles.input}
                    returnKeyType="done"
                    autoCorrect={false}
                    autoCapitalize="none"
                    selection={!addressInputFocused && picked ? { start: 0, end: 0 } : undefined}
                    onFocus={() => setAddressInputFocused(true)}
                    onBlur={() => setAddressInputFocused(false)}
                  />
                </View>
              </View>
              <Text style={styles.addressHintText}>
                Skriv adresse, og eller vælg placering direkte på kortet.
              </Text>

              {addressSuggestLoading ? (
                <View style={styles.addressSuggestStateRow}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.addressSuggestStateText}>Søger adresser…</Text>
                </View>
              ) : null}

              {!!addressSuggestError ? (
                <Text style={styles.addressSuggestErrorText}>{addressSuggestError}</Text>
              ) : null}

              {addressSuggestions.length > 0 ? (
                <View style={styles.addressSuggestionsList}>
                  {addressSuggestions.map((item, idx) => (
                    <TouchableOpacity
                      key={item.id || `${item.label}-${idx}`}
                      style={[styles.addressSuggestionRow, idx === addressSuggestions.length - 1 && styles.addressSuggestionRowLast]}
                      activeOpacity={0.9}
                      onPress={() => applyAddressSuggestion(item)}
                    >
                      <View style={styles.addressSuggestionIconWrap}>
                        <Ionicons name="location-outline" size={15} color={styles._iconPrimary.color} />
                      </View>
                      <View style={styles.addressSuggestionTextWrap}>
                        <Text style={styles.addressSuggestionTitle} numberOfLines={1}>
                          {item.shortLabel || item.label}
                        </Text>
                        {item.secondaryLabel ? (
                          <Text style={styles.addressSuggestionSubtitle} numberOfLines={1}>
                            {item.secondaryLabel}
                          </Text>
                        ) : null}
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}

              <TouchableOpacity onPress={openMap} style={[styles.btn, styles.btnPrimary]} activeOpacity={0.9}>
                <View style={styles.btnRow}>
                  <Ionicons name="map-outline" size={18} color={styles._iconOnPrimary.color} />
                  <Text style={styles.btnPrimaryText}>{picked ? "Redigér på kort" : "Vælg på kort"}</Text>
                </View>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {/* Transport */}
        <View style={styles.card}>
          <SectionHeader
            icon="swap-horizontal-outline"
            title="Transport"
            open={openKey === "transport"}
            onPress={() => toggleSection("transport")}
            subtitle={transportLabel}
          />
          {openKey === "transport" ? (
            <View style={styles.cardBody}>
              <Text style={styles.transportHint}>
                Vælg om mekanikeren skal komme til båden, eller om du afleverer båden selv.
              </Text>

              <View style={styles.transportModeGrid}>
                <TouchableOpacity
                  style={[
                    styles.transportModeCard,
                    !ownerTransports(transportMode) && styles.transportModeCardOn,
                  ]}
                  onPress={() => setTransportMode(TRANSPORT_MODES.PICKUP)}
                  activeOpacity={0.9}
                >
                  <View style={styles.transportModeIconWrap}>
                    <Ionicons
                      name="home-outline"
                      size={18}
                      color={
                        !ownerTransports(transportMode)
                          ? styles._iconPrimary.color
                          : styles._iconMuted.color
                      }
                    />
                  </View>

                  <View style={styles.transportModeTextWrap}>
                    <Text
                      style={[
                        styles.transportModeTitle,
                        !ownerTransports(transportMode) && styles.transportModeTitleOn,
                      ]}
                    >
                      Mekaniker kommer
                    </Text>
                    <Text style={styles.transportModeSub}>Mekanikeren kommer til bådens lokation.</Text>
                  </View>

                  <Ionicons
                    name={!ownerTransports(transportMode) ? "checkmark-circle" : "ellipse-outline"}
                    size={20}
                    color={
                      !ownerTransports(transportMode) ? styles._iconPrimary.color : styles._iconMuted.color
                    }
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.transportModeCard,
                    ownerTransports(transportMode) && styles.transportModeCardOn,
                  ]}
                  onPress={() => setTransportMode(TRANSPORT_MODES.DROPOFF)}
                  activeOpacity={0.9}
                >
                  <View style={styles.transportModeIconWrap}>
                    <Ionicons
                      name="car-outline"
                      size={18}
                      color={
                        ownerTransports(transportMode)
                          ? styles._iconPrimary.color
                          : styles._iconMuted.color
                      }
                    />
                  </View>

                  <View style={styles.transportModeTextWrap}>
                    <Text
                      style={[
                        styles.transportModeTitle,
                        ownerTransports(transportMode) && styles.transportModeTitleOn,
                      ]}
                    >
                      Jeg afleverer båden
                    </Text>
                    <Text style={styles.transportModeSub}>Du afleverer båden hos mekanikeren.</Text>
                  </View>

                  <Ionicons
                    name={ownerTransports(transportMode) ? "checkmark-circle" : "ellipse-outline"}
                    size={20}
                    color={
                      ownerTransports(transportMode) ? styles._iconPrimary.color : styles._iconMuted.color
                    }
                  />
                </TouchableOpacity>
              </View>

              {ownerTransports(transportMode) ? (
                <View style={styles.transportDistanceCard}>
                  <View style={styles.transportDistanceHeader}>
                    <View style={styles.transportDistanceHeaderTextWrap}>
                      <Text style={styles.transportDistanceLabel}>Max afstand du vil aflevere</Text>
                      <Text style={styles.transportDistanceHint}>Brug slider eller preset.</Text>
                    </View>

                    <View style={styles.transportDistancePill}>
                      <Text style={styles.transportDistancePillValue}>{Math.round(deliveryDistanceKm)}</Text>
                      <Text style={styles.transportDistancePillUnit}>km</Text>
                    </View>
                  </View>

                  <View style={styles.transportSliderWrap}>
                    <Slider
                      style={styles.transportSlider}
                      value={deliveryDistanceKm}
                      onValueChange={(value) => setDeliveryDistanceKm(Math.round(value))}
                      minimumValue={1}
                      maximumValue={200}
                      step={1}
                      minimumTrackTintColor={colors.primary}
                      maximumTrackTintColor="#D5DFEA"
                      thumbTintColor={colors.primary}
                      accessibilityLabel="Maks afstand i kilometer"
                    />

                    <View style={styles.transportRangeMeta}>
                      <Text style={styles.transportRangeMetaText}>1 km</Text>
                      <Text style={styles.transportRangeMetaText}>200 km</Text>
                    </View>
                  </View>

                  <View style={styles.transportPresetRow}>
                    {DISTANCE_PRESETS.map((km) => {
                      const active = deliveryDistanceValue === km;
                      return (
                        <TouchableOpacity
                          key={km}
                          onPress={() => setDeliveryDistanceKm(km)}
                          style={[styles.transportPreset, active && styles.transportPresetOn]}
                          activeOpacity={0.9}
                        >
                          <Text style={[styles.transportPresetText, active && styles.transportPresetTextOn]}>
                            {km} km
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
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
              <TouchableOpacity
                style={styles.boatSelectedRow}
                onPress={() => setBoatSelectorOpen((o) => !o)}
                activeOpacity={0.85}
              >
                <Ionicons name="boat" size={18} color={styles._iconPrimary.color} />
                <Text style={styles.boatSelectedName} numberOfLines={1}>
                  {boats.find((b) => String(b.id) === String(boatId))?.name || "Vælg båd"}
                </Text>
                <Ionicons
                  name={boatSelectorOpen ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={styles._iconMuted.color}
                />
              </TouchableOpacity>

              {boatSelectorOpen && (
                <View style={styles.boatDropdown}>
                  {boats.map((b, idx) => {
                    const active = String(boatId) === String(b.id);
                    return (
                      <TouchableOpacity
                        key={b.id}
                        style={[styles.boatDropdownRow, idx < boats.length - 1 && styles.boatDropdownRowBorder]}
                        onPress={() => { setBoatId(b.id); setBoatSelectorOpen(false); }}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name={active ? "boat" : "boat-outline"}
                          size={16}
                          color={active ? styles._iconPrimary.color : styles._iconMuted.color}
                        />
                        <Text style={[styles.boatDropdownText, active && styles.boatDropdownTextActive]}>
                          {b.name}
                        </Text>
                        {active && (
                          <Ionicons name="checkmark" size={16} color={styles._iconPrimary.color} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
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
                  const active = selectedServiceIds.has(String(leaf.id));
                  return (
                    <TouchableOpacity
                      key={leaf.id}
                      onPress={() => onPickService(leaf)}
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

              {selectedServices.length > 0 ? (
                <View style={styles.selectedRow}>
                  <Ionicons name="checkmark" size={16} color={styles._iconOnPrimary.color} />
                  <Text style={styles.selectedText} numberOfLines={2}>
                    Valgt ({selectedServices.length}): {selectedServiceNames.join(", ")}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Deadline */}
        <View style={styles.card}>
          <SectionHeader
            icon="calendar-outline"
            title="Deadline"
            open={openKey === "deadline"}
            onPress={() => toggleSection("deadline")}
            subtitle={
              selectedOption === "Fleksibel" ? "Fleksibel" : `${selectedOption} ${date.toLocaleDateString("da-DK")}`
            }
          />
          {openKey === "deadline" ? (
            <View style={styles.cardBody}>
              <Text style={styles.label}>Hvornår skal det ordnes?</Text>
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
                              placeholderText="Dinghy"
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
          <Text style={styles.bottomTitle}>Opgave</Text>
          <Text style={styles.bottomSub} numberOfLines={1}>
            {bottomSummary}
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

      <AppAlert {...alertProps} />
    </KeyboardAvoidingView>
  );
}
