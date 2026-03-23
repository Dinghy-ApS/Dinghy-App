// components/boatowners/requests/NewRequestScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  ScrollView,
  View,
  Text,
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
import { getBoats } from "../../../services/boatsService";
import { addRequest } from "../../../services/requestsService";
import { getAvailableServices } from "../../../services/providersService";
import { searchAddressSuggestions } from "../../../services/maps/addressAutocomplete";

import styles, { colors } from "../../../styles/boatowners/requests/newRequestStyles";
import { compressImage, compressVideo } from "../../../services/media/compress";
import DinghyAlert from "../../../services/DinghyAlert";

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
   Navigation helper
------------------------------ */
function findNavigatorWithRoute(nav, routeName) {
  let n = nav;
  while (n) {
    const st = n.getState?.();
    const names = st?.routeNames || [];
    if (Array.isArray(names) && names.includes(routeName)) return n;
    n = n.getParent?.();
  }
  return null;
}

/* -----------------------------
   Upload helpers
------------------------------ */
const REQUESTS_BUCKET = "requests";
const MAX_MEDIA = 10;
const DISTANCE_PRESETS = [10, 30, 50, 100];
const TRANSPORT_OWNER_DELIVERS = "owner_delivers";
const TRANSPORT_MECHANIC_COMES = "mechanic_comes";
const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;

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

async function uploadMediaToSupabase(asset, ownerId, requestId) {
  if (!asset?.uri) return null;
  if (!ownerId) throw new Error("Mangler ownerId til upload.");
  if (!requestId) throw new Error("Mangler requestId til upload.");

  const type = asset.type === "video" ? "video" : "image";

  // Compress before upload
  const uploadUri =
    type === "video"
      ? await compressVideo(asset.uri)
      : await compressImage(asset.uri);

  const ext = guessExtFromUri(uploadUri, type === "video" ? "mp4" : "jpg");
  const contentType = contentTypeFromExt(ext);
  const filePath = makeFilePath({ ownerId, requestId, ext });

  const resp = await fetch(uploadUri);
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
    }));
}

function prettyMediaLabel(item, index) {
  const typeLabel = item.type === "video" ? "Video" : "Billede";
  return `${typeLabel} ${index + 1}`;
}

function toPositiveIntOrNull(v) {
  const n = Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeOwnerOnboardingDefaults(raw) {
  const src = raw && typeof raw === "object" ? raw : {};

  const label = String(src.default_location_label || src.home_base_label || "").trim();
  let lat = toFiniteOrNull(src.default_location_lat ?? src.home_base_lat);
  let lng = toFiniteOrNull(src.default_location_lng ?? src.home_base_lng);
  if (lat === 0 && lng === 0 && (!label || label === "0.00000, 0.00000")) {
    lat = null;
    lng = null;
  }
  const hasCoords = lat != null && lng != null;

  const location = hasCoords ? { lat, lng, label } : null;

  const defaultTransportMode =
    String(src.default_transport_mode || "").trim().toLowerCase() === TRANSPORT_OWNER_DELIVERS
      ? TRANSPORT_OWNER_DELIVERS
      : TRANSPORT_MECHANIC_COMES;

  const distanceRaw = toPositiveIntOrNull(src.default_delivery_distance_km ?? src.distance_km);

  return {
    location,
    transportMode: defaultTransportMode,
    deliveryDistanceKm: distanceRaw ?? 30,
  };
}

function compactAddressLabel(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const parts = raw
    .split(",")
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  if (!parts.length) return raw;

  const first = parts[0] || "";
  const second = parts[1] || "";
  const street =
    /\d/.test(first) ? first : /^\d+[A-Za-z]?$/.test(second) ? `${first} ${second}`.trim() : first;

  let postalCity = "";
  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i];
    if (/^\d{3,5}\s+.+/.test(p)) {
      postalCity = p;
      break;
    }
    if (/^\d{3,5}$/.test(p)) {
      const next = parts[i + 1] || "";
      postalCity = next && !/^\d+$/.test(next) && !/^region\b/i.test(next) ? `${p} ${next}` : p;
      break;
    }
  }

  let country = "";
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const p = parts[i];
    if (!p || /^\d/.test(p) || /^region\b/i.test(p)) continue;
    country = p;
    break;
  }

  const out = [];
  const pushUnique = (v) => {
    const s = String(v || "").trim();
    if (!s) return;
    if (out.some((x) => x.toLowerCase() === s.toLowerCase())) return;
    out.push(s);
  };

  pushUnique(street);
  pushUnique(postalCity);
  pushUnique(country);

  return out.length ? out.join(", ") : raw;
}

/* -----------------------------
   UI helper
------------------------------ */
function SectionHeader({ icon, title }) {
  return (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionIconWrap}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

export default function NewRequestScreen({ navigation, route }) {
  const steps = ["Service & titel", "Båd", "Detaljer", "Logistik"];
  const [step, setStep] = useState(0);

  // Stepper
  const DOT_SIZE = 32;
  const [stepperWidth, setStepperWidth] = useState(0);

  const usableTrackWidth = useMemo(() => Math.max(0, stepperWidth - DOT_SIZE), [stepperWidth]);
  const fillWidth = useMemo(() => {
    if (steps.length <= 1) return 0;
    const t = Math.min(1, step / (steps.length - 1));
    return Math.min(usableTrackWidth, Math.max(0, usableTrackWidth * t));
  }, [step, steps.length, usableTrackWidth]);

  const scrollRef = useRef(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [step]);

  /* Auth */
  const [ownerId, setOwnerId] = useState(null);

  /* Data */
  const [boats, setBoats] = useState([]);
  const [boatId, setBoatId] = useState("");
  const [boatSelectorOpen, setBoatSelectorOpen] = useState(false);

  const [catalog, setCatalog] = useState([]);
  const [serviceQuery, setServiceQuery] = useState("");
  const [serviceSearchFocused, setServiceSearchFocused] = useState(false);
  const [selectedServices, setSelectedServices] = useState([]);

  const [requestTitle, setRequestTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedOption, setSelectedOption] = useState("Fleksibel");

  // ✅ Dato: default = i dag (startOfDay)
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

  // Medier
  const [mediaAssets, setMediaAssets] = useState([]);

  // Placering
  const [picked, setPicked] = useState(null);
  const [address, setAddress] = useState("");
  const [addressInputFocused, setAddressInputFocused] = useState(false);
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [addressSuggestLoading, setAddressSuggestLoading] = useState(false);
  const [addressSuggestError, setAddressSuggestError] = useState("");
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [transportMode, setTransportMode] = useState(TRANSPORT_MECHANIC_COMES);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState(30);
  const addressInputRef = useRef(null);
  const suppressAddressSuggestRef = useRef(false);
  const addressSuggestReqRef = useRef(0);
  const defaultRequestPrefsRef = useRef({
    picked: null,
    address: "",
    transportMode: TRANSPORT_MECHANIC_COMES,
    deliveryDistanceKm: 30,
  });

  const deliveryDistanceValue = useMemo(
    () => toPositiveIntOrNull(deliveryDistanceKm),
    [deliveryDistanceKm]
  );

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Smart service suggestions
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const suggestBoatIdRef = useRef(null);

  const addAssets = useCallback((assets) => {
    const incoming = normalizePickedAssets(assets);
    if (!incoming.length) return;

    setMediaAssets((prev) => {
      const merged = [...prev];
      for (const a of incoming) {
        if (merged.some((m) => m.uri === a.uri)) continue;
        merged.push(a);
        if (merged.length >= MAX_MEDIA) break;
      }
      return merged;
    });
  }, []);

  const removeAsset = useCallback((uri) => {
    setMediaAssets((prev) => prev.filter((m) => m.uri !== uri));
  }, []);

  const goToMyBoats = useCallback(() => {
    const navWithBoats = findNavigatorWithRoute(navigation, "OwnerBoats");
    if (navWithBoats) {
      navWithBoats.navigate("OwnerBoats", { from: "NewRequest" });
      return;
    }
    navigation.navigate("OwnerBoats", { from: "NewRequest" });
  }, [navigation]);

  // Init
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data: uData, error: uErr } = await supabase.auth.getUser();
        if (uErr) throw uErr;

        const uid = uData?.user?.id ?? null;
        if (!alive) return;

        setOwnerId(uid);

        const ownerDefaultsPromise = uid
          ? supabase
              .from("owners")
              .select(
                "default_location_label, default_location_lat, default_location_lng, default_transport_mode, default_delivery_distance_km"
              )
              .eq("profile_id", uid)
              .maybeSingle()
              .then(({ data, error }) => {
                if (error) {
                  console.warn("Kunne ikke hente owner-defaults fra DB:", error.message || error);
                  return null;
                }
                return data || null;
              })
          : Promise.resolve(null);

        const [boatsArr, servicesArr, ownerDefaultsRow] = await Promise.all([
          uid ? getBoats(uid) : Promise.resolve([]),
          getAvailableServices().catch(() => []),
          ownerDefaultsPromise,
        ]);

        if (!alive) return;

        const defaults = normalizeOwnerOnboardingDefaults({
          ...(uData?.user?.user_metadata?.owner_onboarding || {}),
          ...(ownerDefaultsRow || {}),
        });
        if (defaults.location) {
          suppressAddressSuggestRef.current = true;
          setPicked(defaults.location);
          if (defaults.location.label) setAddress(compactAddressLabel(defaults.location.label) || defaults.location.label);
          setAddressSuggestions([]);
          setAddressSuggestError("");
        }
        setTransportMode(defaults.transportMode);
        setDeliveryDistanceKm(defaults.deliveryDistanceKm);
        defaultRequestPrefsRef.current = {
          picked: defaults.location ? { ...defaults.location } : null,
          address: defaults.location?.label || "",
          transportMode: defaults.transportMode,
          deliveryDistanceKm: defaults.deliveryDistanceKm,
        };

        const nextBoats = Array.isArray(boatsArr) ? boatsArr : [];
        setBoats(nextBoats);
        if (!boatId && nextBoats.length > 0) setBoatId(nextBoats[0].id);

        setCatalog(Array.isArray(servicesArr) ? servicesArr : []);
      } catch (err) {
        console.error("Init fejl:", err);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh boats når man kommer tilbage
  useFocusEffect(
    useCallback(() => {
      let alive = true;

      (async () => {
        try {
          const uid = ownerId;
          if (!uid) return;

          const boatsArr = await getBoats(uid);
          if (!alive) return;

          const nextBoats = Array.isArray(boatsArr) ? boatsArr : [];
          setBoats(nextBoats);

          if (nextBoats.length > 0) {
            const stillExists = nextBoats.some((b) => b.id === boatId);
            if (!boatId || !stillExists) setBoatId(nextBoats[0].id);
          } else {
            setBoatId("");
          }
        } catch (err) {
          console.error("Fejl ved refresh af både:", err);
        }
      })();

      return () => {
        alive = false;
      };
    }, [ownerId, boatId])
  );

  // Fetch AI service suggestions when boat selection changes
  useEffect(() => {
    if (!boatId || boatId === suggestBoatIdRef.current) return;
    suggestBoatIdRef.current = boatId;

    let alive = true;
    setSuggestions([]);
    setSuggestionsLoading(true);

    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("suggest-service-tasks", {
          body: { boat_id: boatId },
        });
        if (!alive) return;
        if (error) {
          console.warn("[NewRequest] suggest-service-tasks error:", error?.message || error);
          return;
        }
        if (data?.ok && Array.isArray(data.suggestions)) {
          setSuggestions(data.suggestions);
        }
      } catch (e) {
        console.warn("[NewRequest] suggest-service-tasks exception:", e?.message || e);
      } finally {
        if (alive) setSuggestionsLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [boatId]);

  // MapPicker return (brug _pickedTs så samme koordinat stadig trigger)
  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;
  useEffect(() => {
    const pl = pickedLocation;
    const lat = toFiniteOrNull(pl?.lat);
    const lng = toFiniteOrNull(pl?.lng);
    if (lat != null && lng != null) {
      suppressAddressSuggestRef.current = true;
      setPicked({ lat, lng, label: pl?.label || "" });
      if (pl?.label) setAddress(compactAddressLabel(pl.label) || pl.label);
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

  const findLeafForSuggestion = useCallback(
    (suggestionTitle) => {
      const needle = String(suggestionTitle || "").toLowerCase().trim();
      if (!needle) return null;
      const exact = leaves.find((l) => l.name.toLowerCase() === needle);
      if (exact) return exact;
      const partial = leaves.find((l) => needle.includes(l.name.toLowerCase()));
      if (partial) return partial;
      const words = needle.split(/\s+/).filter((w) => w.length > 2);
      return leaves.find((l) => words.some((w) => l.name.toLowerCase().includes(w))) || null;
    },
    [leaves]
  );

  const onPickSuggestion = useCallback(
    (suggestion) => {
      const leaf = findLeafForSuggestion(suggestion.title);
      if (leaf) {
        onPickService(leaf);
      } else {
        setServiceQuery(suggestion.title);
        setServiceSearchFocused(true);
      }
    },
    [findLeafForSuggestion, onPickService]
  );

  const selectedServiceIds = useMemo(
    () => new Set(selectedServices.map((s) => String(s.id))),
    [selectedServices]
  );

  const selectedServiceNames = useMemo(
    () =>
      selectedServices
        .map((s) => String(s.name || "").trim())
        .filter(Boolean),
    [selectedServices]
  );

  const pickedDisplayLabel = useMemo(
    () => compactAddressLabel(picked?.label || ""),
    [picked?.label]
  );

  // Opdelt adresse til pæn visning: [gade, postnr+by, land]
  const pickedAddressParts = useMemo(() => {
    if (!pickedDisplayLabel) return null;
    const parts = pickedDisplayLabel.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) return null;
    return {
      street: parts[0] || "",
      postalCity: parts[1] || "",
      country: parts[2] || "",
    };
  }, [pickedDisplayLabel]);

  const onPickService = (leaf) => {
    const id = String(leaf.id);
    setSelectedServices((prev) => {
      const exists = prev.some((s) => String(s.id) === id);
      if (exists) return prev.filter((s) => String(s.id) !== id);
      return [...prev, { id, name: String(leaf.name || id) }];
    });
  };

  const applyAddressSuggestion = useCallback((suggestion) => {
    const lat = toFiniteOrNull(suggestion?.lat);
    const lng = toFiniteOrNull(suggestion?.lng);
    if (lat == null || lng == null) return false;

    const label = String(suggestion?.label || "").trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    const displayLabel = compactAddressLabel(label) || label;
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
        setAddressSuggestions([]);
      }
    },
    [picked]
  );

  useEffect(() => {
    const q = String(address || "").trim();

    if (suppressAddressSuggestRef.current) {
      suppressAddressSuggestRef.current = false;
      return;
    }

    if (q.length < ADDRESS_SUGGEST_MIN_QUERY) {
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
        const results = await searchAddressSuggestions(q, { limit: 6, preferDenmark: true });
        if (addressSuggestReqRef.current !== reqId) return;
        setAddressSuggestions(results);
      } catch (err) {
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

  // Geocode / brug foreslået adresse
  const geocodeAddress = useCallback(async () => {
    const query = address.trim();
    if (!query) return DinghyAlert.show("Adresse mangler", "Skriv en adresse.", { type: "warning" });

    const queryLower = query.toLowerCase();
    const exact = addressSuggestions.find((s) => {
      const l = String(s?.label || "").trim().toLowerCase();
      const short = String(s?.shortLabel || "").trim().toLowerCase();
      return l === queryLower || short === queryLower;
    });

    setResolvingAddress(true);
    try {
      if (exact && applyAddressSuggestion(exact)) {
        DinghyAlert.show("OK", "Placering sat ud fra adressen.", { type: "success" });
        return;
      }

      const top = await searchAddressSuggestions(query, { limit: 1, preferDenmark: true });
      if (top[0] && applyAddressSuggestion(top[0])) {
        DinghyAlert.show("OK", "Placering sat ud fra adressen.", { type: "success" });
        return;
      }

      const res = await Location.geocodeAsync(query);
      if (!res?.length) {
        return DinghyAlert.show("Ikke fundet", "Kunne ikke finde adressen. Vælg på kortet i stedet.", { type: "info" });
      }
      const { latitude, longitude } = res[0];
      const fallback = { lat: latitude, lng: longitude, label: query };
      applyAddressSuggestion(fallback);
      DinghyAlert.show("OK", "Placering sat ud fra adressen.", { type: "success" });
    } catch {
      DinghyAlert.show("Fejl", "Kunne ikke slå adressen op. Vælg på kortet.", { type: "danger" });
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
    });
  }, [navigation, picked, address, route?.name, route?.key]);

  /* ✅ Dato: bloker fortid */
  const onChangeDate = useCallback(
    (event, selectedDate) => {
      if (Platform.OS !== "ios") setShowDatePicker(false);

      // "dismissed" på Android
      if (!selectedDate) return;

      const next = startOfDay(selectedDate);
      const today = startOfDay(new Date());

      if (next.getTime() < today.getTime()) {
        setDate(today);
        DinghyAlert.show("Ugyldig dato", "Du kan ikke vælge en dato der er gået. Vælg i dag eller en fremtidig dato.", { type: "warning" });
        return;
      }

      setDate(next);
    },
    [setDate]
  );

  /* Medier: galleri */
  const pickMediaFromLibrary = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til dine billeder/videoer", { type: "warning" });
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
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til kameraet", { type: "warning" });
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
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til kameraet", { type: "warning" });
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
        { options: ["Annuller", "Tag billede", "Tag video"], cancelButtonIndex: 0 },
        (buttonIndex) => {
          if (buttonIndex === 1) takePhoto();
          if (buttonIndex === 2) takeVideo();
        }
      );
    } else {
      DinghyAlert.custom({
        title: "Kamera",
        message: "Vælg hvad du vil tage",
        actions: [
          { label: "Annuller", style: "cancel", onPress: () => {} },
          { label: "Tag billede", style: "primary", onPress: takePhoto },
          { label: "Tag video", style: "primary", onPress: takeVideo },
        ],
      });
    }
  }, [takePhoto, takeVideo]);

  /* Validation */
  const validateStep = useCallback(
    (idx) => {
      // step 0: Service & titel — requires at least one service
      if (idx === 0) return selectedServices.length > 0;

      // step 1: Båd — requires a boat selected
      if (idx === 1) return !!boatId;

      // step 2: Detaljer — no required fields
      if (idx === 2) return true;

      // step 3: Logistik — requires coords, transport valid, date valid
      if (idx === 3) {
        const hasCoords = toFiniteOrNull(picked?.lat) != null && toFiniteOrNull(picked?.lng) != null;
        if (!hasCoords) return false;
        if (transportMode === TRANSPORT_OWNER_DELIVERS && !deliveryDistanceValue) return false;
        if (selectedOption !== "Fleksibel") {
          if (!date) return false;
          if (isPastDay(date)) return false;
        }
        return true;
      }

      return true;
    },
    [
      picked,
      boatId,
      transportMode,
      deliveryDistanceValue,
      selectedServices.length,
      selectedOption,
      date,
    ]
  );

  const next = () => {
    if (step === 0) {
      if (selectedServices.length === 0) {
        return DinghyAlert.show("Tjek trin 1", "Vælg mindst én service.", { type: "info" });
      }
    }

    if (step === 1) {
      if (boats.length === 0) {
        return DinghyAlert.confirm(
          "Tilføj en båd",
          "For at oprette en serviceopgave skal du først tilføje en båd under Mine både.",
          {
            confirmLabel: "Gå til Mine både",
            onConfirm: goToMyBoats,
          }
        );
      }
      if (!boatId) return DinghyAlert.show("Tjek trin 2", "Vælg en båd.", { type: "info" });
    }

    // step 2 has no required fields — always passes

    if (step === 3) {
      const hasCoords = toFiniteOrNull(picked?.lat) != null && toFiniteOrNull(picked?.lng) != null;
      if (!hasCoords) return DinghyAlert.show("Tjek trin 4", "Vælg en placering (adresse eller kort).", { type: "info" });
      if (transportMode === TRANSPORT_OWNER_DELIVERS && !deliveryDistanceValue) {
        return DinghyAlert.show("Tjek trin 4", "Angiv hvor langt du maksimalt afleverer båden (km).", { type: "info" });
      }
      if (selectedOption !== "Fleksibel" && isPastDay(date)) {
        return DinghyAlert.show("Tjek trin 4", "Du kan ikke vælge en dato der er gået. Vælg i dag eller frem.", { type: "warning" });
      }
    }

    if (step <= steps.length - 1) setStep(step + 1);
  };

  const prev = () => {
    if (step > 0) setStep(step - 1);
  };

  const jumpBackTo = (idx) => {
    if (idx < step) setStep(idx);
  };

  const resetForm = useCallback(() => {
    const defaults = defaultRequestPrefsRef.current;
    setStep(0);
    setServiceQuery("");
    setSelectedServices([]);
    setRequestTitle("");
    setDescription("");
    setSelectedOption("Fleksibel");
    setDate(startOfDay(new Date()));
    setShowDatePicker(false);
    setMediaAssets([]);
    setAddressSuggestions([]);
    setAddressSuggestError("");
    setAddressSuggestLoading(false);
    setResolvingAddress(false);
    suppressAddressSuggestRef.current = true;
    setPicked(defaults.picked ? { ...defaults.picked } : null);
    setAddress(defaults.address || "");
    setTransportMode(defaults.transportMode || TRANSPORT_MECHANIC_COMES);
    setDeliveryDistanceKm(defaults.deliveryDistanceKm || 30);
  }, []);

  /* Submit */
  const handleSave = async () => {
    if (!boatId) return DinghyAlert.show("Fejl", "Vælg en båd først.", { type: "danger" });
    if (selectedServices.length === 0) return DinghyAlert.show("Fejl", "Vælg mindst én service.", { type: "danger" });
    const pickedLat = toFiniteOrNull(picked?.lat);
    const pickedLng = toFiniteOrNull(picked?.lng);
    if (pickedLat == null || pickedLng == null) {
      return DinghyAlert.show("Vælg placering", "Vælg en placering (adresse eller kort).", { type: "info" });
    }
    if (transportMode === TRANSPORT_OWNER_DELIVERS && !deliveryDistanceValue) {
      return DinghyAlert.show("Fejl", "Angiv hvor langt du maksimalt afleverer båden (km).", { type: "danger" });
    }

    // ✅ blokér fortids-dato ved submit (double safety)
    if (selectedOption !== "Fleksibel") {
      if (isPastDay(date)) {
        return DinghyAlert.show("Ugyldig dato", "Du kan ikke oprette en serviceopgave til en dato der er gået.", { type: "warning" });
      }
    }

    try {
      setSubmitting(true);

      const { data: uData, error: uErr } = await supabase.auth.getUser();
      if (uErr) throw uErr;

      const uid = uData?.user?.id;
      if (!uid) throw new Error("Ikke logget ind.");

      const location = {
        lat: pickedLat,
        lng: pickedLng,
        label: picked.label || "",
        geohash: geohashForLocation([pickedLat, pickedLng]),
      };

      // ✅ deadline = null hvis fleksibel, ellers startOfDay(dato)
      const deadlineISO =
        selectedOption === "Fleksibel" ? null : startOfDay(date).toISOString();
      const primaryService = selectedServices[0] || null;
      const mergedServiceName = selectedServiceNames.join(", ");
      const ownerDeliversBoat = transportMode === TRANSPORT_OWNER_DELIVERS;
      const ownerDeliveryDistanceKm = ownerDeliversBoat ? deliveryDistanceValue : null;

      const reqPayload = {
        title: requestTitle.trim() || null,
        service_type: primaryService?.id || "",
        service_name: mergedServiceName || null,
        description: description?.trim() || "",
        deadline: deadlineISO,
        deadlineType: selectedOption,
        status: "open",
        image_url: null,
        location,
        owner_delivers_boat: ownerDeliversBoat,
        owner_delivery_distance_km: ownerDeliveryDistanceKm,
        payload: {
          title: requestTitle.trim() || null,
          service_types: selectedServices.map((s) => s.id),
          service_names: selectedServiceNames,
          services: selectedServices.map((s) => ({ id: s.id, name: s.name })),
          transport_mode: transportMode,
          owner_delivers_boat: ownerDeliversBoat,
          owner_delivery_distance_km: ownerDeliveryDistanceKm,
        },
      };

      const requestId = await addRequest(uid, boatId, reqPayload);
      if (!requestId) throw new Error("Kunne ikke få requestId tilbage fra addRequest.");

      // Upload medier
      let uploaded = [];
      if (mediaAssets.length > 0) {
        for (const a of mediaAssets.slice(0, MAX_MEDIA)) {
          const up = await uploadMediaToSupabase(a, uid, requestId);
          if (up?.path) uploaded.push(up);
        }

        const { error: updMediaErr } = await supabase
          .from("service_requests")
          .update({ media: uploaded })
          .eq("id", requestId);

        if (updMediaErr) throw updMediaErr;

        const firstImagePath = uploaded.find((x) => x.type === "image")?.path ?? null;
        if (firstImagePath) {
          const { error: updImgErr } = await supabase
            .from("service_requests")
            .update({ image_url: firstImagePath })
            .eq("id", requestId);

          if (updImgErr) throw updImgErr;
        }
      }

      DinghyAlert.show("Succes", "Opgave oprettet!", {
        type: "success",
        onPress: () => {
          resetForm();
          navigation.navigate("OwnerRoot", { screen: "OwnerJobs" });
        },
      });
    } catch (err) {
      console.error("Fejl ved oprettelse af request:", err);
      DinghyAlert.show("Fejl", err?.message || "Kunne ikke oprette opgaven.", { type: "danger" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const canPrev = step > 0;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 84 : 0}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerWrap}>
          <View style={styles.headerIcon}>
            <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.header}>Opret ny serviceopgave</Text>
            <Text style={styles.headerSub}>
              Udfyld trin for trin - så matcher vi dig med den rette mekaniker.
            </Text>
          </View>
        </View>

        {/* Stepper */}
        <View
          style={styles.progressWrap}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w && w !== stepperWidth) setStepperWidth(w);
          }}
        >
          <View pointerEvents="none" style={styles.progressTrack} />
          <View pointerEvents="none" style={[styles.progressFill, { width: fillWidth }]} />

          <View style={styles.progressRow}>
            {steps.map((title, idx) => {
              const isSummary = step >= steps.length;
              const done = isSummary ? true : idx < step;
              const active = isSummary ? false : idx === step;
              const canJump = idx < step;

              return (
                <TouchableOpacity
                  key={title}
                  style={styles.progressItem}
                  activeOpacity={canJump ? 0.7 : 1}
                  onPress={() => canJump && jumpBackTo(idx)}
                  disabled={!canJump}
                >
                  <View
                    style={[
                      styles.progressDot,
                      done && styles.progressDotDone,
                      active && styles.progressDotActive,
                    ]}
                  >
                    {done ? (
                      <Ionicons name="checkmark" size={16} color={styles._stepOnDone.color} />
                    ) : (
                      <Text style={[styles.progressNumber, active && styles.progressNumberActive]}>
                        {idx + 1}
                      </Text>
                    )}
                  </View>

                  <Text
                    style={[
                      styles.progressLabel,
                      active && styles.progressLabelActive,
                      done && styles.progressLabelDone,
                    ]}
                    numberOfLines={2}
                  >
                    {title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* STEP 0 – Service & titel */}
        {step === 0 && (
          <View style={styles.card}>
            <SectionHeader icon="construct-outline" title="Service & titel" />

            {/* Service search input */}
            <View style={styles.inputWrapper}>
              <View style={styles.inputRow}>
                <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
                <TextInput
                  placeholder="Søg fx 'motor', 'polering'…"
                  value={serviceQuery}
                  onChangeText={setServiceQuery}
                  style={styles.input}
                  returnKeyType="search"
                  onFocus={() => setServiceSearchFocused(true)}
                  onBlur={() => setTimeout(() => setServiceSearchFocused(false), 150)}
                />
                {serviceQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setServiceQuery("")} activeOpacity={0.7}>
                    <Ionicons name="close-circle" size={18} color={styles._iconMuted.color} />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Compact service list – kun synlig når søgefelt er i fokus */}
            {serviceSearchFocused && (serviceQuery.trim() ? filteredLeaves : leaves.slice(0, 8)).length > 0 && (
              <View style={styles.serviceList}>
                <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
                  {(serviceQuery.trim() ? filteredLeaves : leaves.slice(0, 8)).map((leaf, idx, arr) => {
                    const active = selectedServiceIds.has(String(leaf.id));
                    return (
                      <TouchableOpacity
                        key={leaf.id}
                        style={[
                          styles.serviceListRow,
                          active && styles.serviceListRowSelected,
                          idx === arr.length - 1 && styles.serviceListRowLast,
                        ]}
                        onPress={() => onPickService(leaf)}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name={active ? "checkmark-circle" : "ellipse-outline"}
                          size={18}
                          color={active ? styles._iconPrimary.color : styles._iconMuted.color}
                        />
                        <Text style={[styles.serviceListName, active && styles.serviceListNameSelected]} numberOfLines={1}>
                          {leaf.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Selected chips */}
            {selectedServices.length > 0 && (
              <View style={styles.serviceChipsRow}>
                {selectedServices.map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    style={styles.serviceChip}
                    onPress={() => onPickService(s)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.serviceChipText}>{s.name}</Text>
                    <Ionicons name="close-circle" size={14} color={styles._iconPrimary.color} style={styles.serviceChipRemove} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* AI suggestions from selected boat */}
            {(suggestionsLoading || suggestions.length > 0) && (
              <View style={{ marginTop: 14 }}>
                <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8, gap: 6 }}>
                  <Ionicons name="sparkles-outline" size={15} color={colors.primary} />
                  <Text style={[styles.sectionTitle, { fontSize: 13, color: styles._iconMuted.color }]}>
                    {suggestionsLoading ? "Henter forslag…" : "Foreslåede services til din båd"}
                  </Text>
                  {suggestionsLoading && <ActivityIndicator size="small" color={colors.primary} />}
                </View>

                {suggestions.length > 0 && (
                  <View style={styles.serviceChipsRow}>
                    {suggestions.map((s, idx) => {
                      const alreadySelected = !!findLeafForSuggestion(s.title) &&
                        selectedServiceIds.has(String(findLeafForSuggestion(s.title)?.id ?? ""));
                      return (
                        <TouchableOpacity
                          key={idx}
                          style={[
                            styles.serviceChip,
                            alreadySelected && { opacity: 0.5 },
                            { backgroundColor: s.priority === "high" ? "#FEF2F2" : "#F0F7FF" },
                          ]}
                          onPress={() => !alreadySelected && onPickSuggestion(s)}
                          activeOpacity={0.8}
                          disabled={alreadySelected}
                        >
                          <Text style={[styles.serviceChipText, { color: s.priority === "high" ? "#DC2626" : colors.primary }]}>
                            {s.title}
                          </Text>
                          {!alreadySelected && (
                            <Ionicons name="add-circle-outline" size={14} color={s.priority === "high" ? "#DC2626" : colors.primary} style={styles.serviceChipRemove} />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {/* Titel input */}
            <View style={[styles.inputWrapper, { marginTop: 14 }]}>
              <View style={styles.inputRow}>
                <Ionicons name="create-outline" size={18} color={styles._iconMuted.color} />
                <TextInput
                  style={styles.input}
                  placeholder="Titel – fx Klargøring til sæsonstart"
                  value={requestTitle}
                  onChangeText={setRequestTitle}
                  returnKeyType="done"
                />
              </View>
            </View>
          </View>
        )}

        {/* STEP 1 – Båd */}
        {step === 1 && (
          <View style={styles.card}>
            <SectionHeader icon="boat-outline" title="Båd" />

            {boats.length === 0 ? (
              <View style={styles.emptyBoatWrap}>
                <Text style={styles.emptyBoatTitle}>Ingen både endnu</Text>
                <Text style={styles.emptyBoatText}>
                  For at oprette en serviceopgave skal du først tilføje en båd under "Mine både".
                </Text>

                <TouchableOpacity
                  onPress={goToMyBoats}
                  style={[styles.primaryBtn, { marginTop: 12 }]}
                  activeOpacity={0.9}
                >
                  <View style={styles.btnRow}>
                    <Ionicons name="boat-outline" size={18} color={styles._iconOnPrimary.color} />
                    <Text style={styles.primaryBtnText}>Gå til Mine både</Text>
                  </View>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.boatSelectedRow}
                  onPress={() => setBoatSelectorOpen((o) => !o)}
                  activeOpacity={0.85}
                >
                  <Ionicons name="boat" size={18} color={styles._iconPrimary.color} />
                  <Text style={styles.boatSelectedName} numberOfLines={1}>
                    {boats.find((b) => b.id === boatId)?.name || "Vælg båd"}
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
                      const active = boatId === b.id;
                      return (
                        <TouchableOpacity
                          key={b.id}
                          style={[
                            styles.boatDropdownRow,
                            idx < boats.length - 1 && styles.boatDropdownRowBorder,
                          ]}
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
              </>
            )}
          </View>
        )}

        {/* STEP 2 – Detaljer */}
        {step === 2 && (
          <>
            <View style={styles.card}>
              <SectionHeader icon="document-text-outline" title="Beskrivelse" />
              <View style={styles.inputWrapper}>
                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  placeholder="Beskriv opgaven"
                  value={description}
                  onChangeText={setDescription}
                  multiline
                />
              </View>
            </View>

            <View style={styles.card}>
              <SectionHeader icon="images-outline" title="Billeder & video (valgfrit)" />

              <View style={styles.imagesRow}>
                <TouchableOpacity
                  style={[styles.outlineBtn, styles.mediaBtn]}
                  onPress={pickMediaFromLibrary}
                  activeOpacity={0.9}
                >
                  <View style={styles.btnRow}>
                    <Ionicons name="image-outline" size={18} color={styles._iconPrimary.color} />
                    <Text style={styles.outlineBtnText}>Fra galleri</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.outlineBtn, styles.mediaBtn]}
                  onPress={openCameraMenu}
                  activeOpacity={0.9}
                >
                  <View style={styles.btnRow}>
                    <Ionicons name="camera-outline" size={18} color={styles._iconPrimary.color} />
                    <Text style={styles.outlineBtnText}>Kamera</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {mediaAssets.length > 0 && (
                <View style={styles.attachmentsWrap}>
                  {mediaAssets.map((m, idx) => (
                    <View key={m.uri} style={styles.attachmentRow}>
                      {m.type === "image" ? (
                        <Image source={{ uri: m.uri }} style={styles.attachmentThumb} />
                      ) : (
                        <View style={styles.attachmentThumbVideo}>
                          <Ionicons name="videocam" size={22} color={styles._iconPrimary.color} />
                          <Text style={styles.attachmentVideoText}>VIDEO</Text>
                        </View>
                      )}

                      <View style={styles.attachmentMeta}>
                        <Text style={styles.attachmentTitle}>{prettyMediaLabel(m, idx)}</Text>
                        <Text style={styles.attachmentSub}>Klar til upload</Text>
                      </View>

                      <TouchableOpacity onPress={() => removeAsset(m.uri)} activeOpacity={0.8}>
                        <Text style={styles.removeText}>Fjern</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        )}

        {/* STEP 3 – Logistik */}
        {step === 3 && (
          <>
            {/* Placering card */}
            <View style={styles.card}>
              <SectionHeader icon="location-outline" title="Placering" />

              <View style={styles.inputWrapper}>
                <View style={styles.inputRow}>
                  <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
                  <TextInput
                    ref={addressInputRef}
                    value={address}
                    onChangeText={onChangeAddress}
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
                      key={item.id}
                      style={[
                        styles.addressSuggestionRow,
                        idx === addressSuggestions.length - 1 && styles.addressSuggestionRowLast,
                      ]}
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

              <TouchableOpacity
                onPress={openMap}
                style={[styles.primaryBtn, styles.btnBig]}
                activeOpacity={0.9}
              >
                <View style={styles.btnRow}>
                  <Ionicons name="map-outline" size={18} color={styles._iconOnPrimary.color} />
                  <Text style={styles.primaryBtnText}>{picked ? "Redigér på kort" : "Vælg på kort"}</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Transport compact card */}
            <View style={styles.card}>
              <SectionHeader icon="swap-horizontal-outline" title="Transport" />

              <View style={styles.transportCompactRow}>
                <TouchableOpacity
                  style={[styles.transportCompactBtn, transportMode === TRANSPORT_MECHANIC_COMES && styles.transportCompactBtnOn]}
                  onPress={() => setTransportMode(TRANSPORT_MECHANIC_COMES)}
                  activeOpacity={0.9}
                >
                  <Ionicons
                    name="home-outline"
                    size={15}
                    color={transportMode === TRANSPORT_MECHANIC_COMES ? styles._iconPrimary.color : styles._iconMuted.color}
                  />
                  <Text style={[styles.transportCompactText, transportMode === TRANSPORT_MECHANIC_COMES && styles.transportCompactTextOn]}>
                    Mekaniker kommer
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.transportCompactBtn, transportMode === TRANSPORT_OWNER_DELIVERS && styles.transportCompactBtnOn]}
                  onPress={() => setTransportMode(TRANSPORT_OWNER_DELIVERS)}
                  activeOpacity={0.9}
                >
                  <Ionicons
                    name="car-outline"
                    size={15}
                    color={transportMode === TRANSPORT_OWNER_DELIVERS ? styles._iconPrimary.color : styles._iconMuted.color}
                  />
                  <Text style={[styles.transportCompactText, transportMode === TRANSPORT_OWNER_DELIVERS && styles.transportCompactTextOn]}>
                    Jeg afleverer
                  </Text>
                </TouchableOpacity>
              </View>

              {transportMode === TRANSPORT_OWNER_DELIVERS && (
                <View style={styles.transportDistanceCard}>
                  <View style={styles.transportDistanceHeader}>
                    <View style={styles.transportDistanceHeaderTextWrap}>
                      <Text style={styles.transportDistanceLabel}>Max afstand du vil aflevere</Text>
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
                      onValueChange={(v) => setDeliveryDistanceKm(Math.round(v))}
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
              )}
            </View>

            {/* Deadline card */}
            <View style={styles.card}>
              <SectionHeader icon="calendar-outline" title="Deadline" />

              <Text style={styles.label}>Hvornår skal det ordnes?</Text>
              <View style={styles.optionRow}>
                {["På Dato", "Før Dato", "Fleksibel"].map((option) => {
                  const active = selectedOption === option;
                  return (
                    <TouchableOpacity
                      key={option}
                      style={[styles.optionButton, active && styles.optionButtonSelected]}
                      onPress={() => {
                        setSelectedOption(option);
                        if (option !== "Fleksibel" && isPastDay(date)) {
                          setDate(startOfDay(new Date()));
                        }
                        setShowDatePicker(false);
                      }}
                      activeOpacity={0.9}
                    >
                      <View style={styles.optionBtnRow}>
                        <Ionicons
                          name={
                            option === "Fleksibel"
                              ? "swap-horizontal-outline"
                              : option === "Før Dato"
                              ? "hourglass-outline"
                              : "calendar-outline"
                          }
                          size={16}
                          color={active ? styles._iconOnPrimary.color : styles._iconMuted.color}
                        />
                        <Text style={[styles.optionText, active && styles.optionTextSelected]}>{option}</Text>
                      </View>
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

          </>
        )}

        {/* OPSUMMERING – fylder hele siden */}
        {step === steps.length && (
          <>
            <View style={styles.summaryPageHero}>
              <View style={styles.summaryPageIconWrap}>
                <Ionicons name="checkmark-circle" size={36} color={colors.primary} />
              </View>
              <Text style={styles.summaryPageTitle}>Klar til at sende!</Text>
              <Text style={styles.summaryPageSub}>
                Tjek oplysningerne nedenfor, og tryk "Gem opgave" når du er klar.
              </Text>
            </View>

            <View style={styles.summaryPageCard}>
              <Text style={styles.summaryPageSection}>Service & titel</Text>
              <View style={styles.summaryPageRow}>
                <Ionicons name="construct-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue} numberOfLines={2}>
                  {selectedServiceNames.length ? selectedServiceNames.join(", ") : "-"}
                </Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="create-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>{requestTitle?.trim() || "-"}</Text>
              </View>
            </View>

            <View style={styles.summaryPageCard}>
              <Text style={styles.summaryPageSection}>Båd</Text>
              <View style={styles.summaryPageRow}>
                <Ionicons name="boat-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>{boats.find((b) => b.id === boatId)?.name || "-"}</Text>
              </View>
            </View>

            <View style={styles.summaryPageCard}>
              <Text style={styles.summaryPageSection}>Logistik</Text>
              <View style={styles.summaryPageRow}>
                <Ionicons name="location-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue} numberOfLines={2}>{pickedDisplayLabel || picked?.label || "-"}</Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="swap-horizontal-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {transportMode === TRANSPORT_OWNER_DELIVERS
                    ? `Jeg afleverer (max ${deliveryDistanceValue || "-"} km)`
                    : "Mekaniker kommer til båden"}
                </Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="calendar-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {selectedOption === "Fleksibel"
                    ? "Fleksibel"
                    : `${selectedOption} ${date.toLocaleDateString("da-DK")}`}
                </Text>
              </View>
            </View>

            {mediaAssets.length > 0 && (
              <View style={styles.summaryPageCard}>
                <Text style={styles.summaryPageSection}>Vedhæftninger</Text>
                <View style={styles.summaryPageRow}>
                  <Ionicons name="attach-outline" size={15} color={styles._iconPrimary.color} />
                  <Text style={styles.summaryPageValue}>
                    {mediaAssets.length} fil{mediaAssets.length !== 1 ? "er" : ""}
                  </Text>
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Sticky wizard navigation */}
      <View style={styles.wizardNav}>
        <View style={styles.wizardRow}>
          <TouchableOpacity
            onPress={prev}
            disabled={!canPrev || submitting}
            style={[styles.wizardBtn, (!canPrev || submitting) && styles.wizardBtnDisabled]}
            activeOpacity={0.9}
          >
            <View style={styles.btnRow}>
              <Ionicons name="arrow-back-outline" size={18} color={styles._iconText.color} />
              <Text style={styles.wizardBtnText}>Tilbage</Text>
            </View>
          </TouchableOpacity>

          {step === steps.length ? (
            <TouchableOpacity
              onPress={handleSave}
              disabled={submitting}
              style={[styles.wizardBtn, styles.wizardBtnPrimary, submitting && styles.wizardBtnDisabled]}
              activeOpacity={0.9}
            >
              <View style={styles.btnRow}>
                <Ionicons name="checkmark-circle-outline" size={18} color={styles._iconOnPrimary.color} />
                <Text style={[styles.wizardBtnText, styles.wizardBtnTextPrimary]}>
                  {submitting ? "Gemmer..." : "Gem opgave"}
                </Text>
              </View>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={next}
              style={[
                styles.wizardBtn,
                styles.wizardBtnPrimary,
                (!validateStep(step) || submitting) && styles.wizardBtnDisabled,
              ]}
              disabled={!validateStep(step) || submitting}
              activeOpacity={0.9}
            >
              <View style={styles.btnRow}>
                <Text style={[styles.wizardBtnText, styles.wizardBtnTextPrimary]}>Næste</Text>
                <Ionicons name="arrow-forward-outline" size={18} color={styles._iconOnPrimary.color} />
              </View>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
