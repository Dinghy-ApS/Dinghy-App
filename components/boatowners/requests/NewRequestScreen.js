// components/boatowners/requests/NewRequestScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Platform,
  Image,
  KeyboardAvoidingView,
  ActionSheetIOS,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Checkbox from "expo-checkbox";
import DateTimePicker from "@react-native-community/datetimepicker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";

import { supabase } from "../../../supabase";
import { getBoats } from "../../../services/boatsService";
import { addRequest } from "../../../services/requestsService";
import { getAvailableServices } from "../../../services/providersService";

import styles, { colors } from "../../../styles/boatowners/requests/newRequestStyles";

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
const NEW_REQUEST_DRAFT_VERSION = 1;

function getDraftStorageKey(ownerId) {
  return `owner:new-request:draft:v${NEW_REQUEST_DRAFT_VERSION}:${ownerId}`;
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
    }));
}

function prettyMediaLabel(item, index) {
  const typeLabel = item.type === "video" ? "Video" : "Billede";
  return `${typeLabel} ${index + 1}`;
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
  const steps = ["Placering & båd", "Service", "Budget & tid", "Detaljer"];
  const [step, setStep] = useState(0);

  // Stepper
  const DOT_SIZE = 32;
  const [stepperWidth, setStepperWidth] = useState(0);

  const usableTrackWidth = useMemo(() => Math.max(0, stepperWidth - DOT_SIZE), [stepperWidth]);
  const fillWidth = useMemo(() => {
    if (steps.length <= 1) return 0;
    const t = step / (steps.length - 1);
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

  const [catalog, setCatalog] = useState([]);
  const [serviceQuery, setServiceQuery] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [serviceName, setServiceName] = useState("");

  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("");
  const [selectedOption, setSelectedOption] = useState("Fleksibel");
  const [isSpecificTime, setIsSpecificTime] = useState(false);
  const [selectedTime, setSelectedTime] = useState("");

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

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftPrompted, setDraftPrompted] = useState(false);

  const draftKey = useMemo(() => (ownerId ? getDraftStorageKey(ownerId) : null), [ownerId]);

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

  const canSaveDraft = useMemo(() => {
    return Boolean(
      step > 0 ||
        serviceType ||
        serviceName ||
        serviceQuery.trim() ||
        description.trim() ||
        budget ||
        selectedOption !== "Fleksibel" ||
        isSpecificTime ||
        selectedTime ||
        picked?.lat ||
        picked?.lng ||
        address.trim() ||
        mediaAssets.length > 0
    );
  }, [
    step,
    serviceType,
    serviceName,
    serviceQuery,
    description,
    budget,
    selectedOption,
    isSpecificTime,
    selectedTime,
    picked,
    address,
    mediaAssets.length,
  ]);

  const buildDraftPayload = useCallback(() => {
    return {
      version: NEW_REQUEST_DRAFT_VERSION,
      savedAt: new Date().toISOString(),
      step,
      boatId: boatId || "",
      serviceQuery: serviceQuery || "",
      serviceType: serviceType || "",
      serviceName: serviceName || "",
      description: description || "",
      budget: budget || "",
      selectedOption,
      isSpecificTime: !!isSpecificTime,
      selectedTime: selectedTime || "",
      dateISO: startOfDay(date).toISOString(),
      picked:
        picked && Number.isFinite(Number(picked.lat)) && Number.isFinite(Number(picked.lng))
          ? {
              lat: Number(picked.lat),
              lng: Number(picked.lng),
              label: String(picked.label || ""),
            }
          : null,
      address: address || "",
      mediaAssets: mediaAssets
        .slice(0, MAX_MEDIA)
        .map((m) => ({ uri: m.uri, type: m.type === "video" ? "video" : "image" })),
    };
  }, [
    step,
    boatId,
    serviceQuery,
    serviceType,
    serviceName,
    description,
    budget,
    selectedOption,
    isSpecificTime,
    selectedTime,
    date,
    picked,
    address,
    mediaAssets,
  ]);

  const applyDraftPayload = useCallback(
    (payload) => {
      if (!payload || typeof payload !== "object") return false;

      const rawStep = Number(payload.step);
      if (Number.isFinite(rawStep)) {
        setStep(Math.max(0, Math.min(steps.length - 1, rawStep)));
      }

      setBoatId(String(payload.boatId || ""));
      setServiceQuery(String(payload.serviceQuery || ""));
      setServiceType(String(payload.serviceType || ""));
      setServiceName(String(payload.serviceName || ""));
      setDescription(String(payload.description || ""));
      setBudget(normalizeBudgetInput(payload.budget));

      const nextOption = ["På Dato", "Før Dato", "Fleksibel"].includes(payload.selectedOption)
        ? payload.selectedOption
        : "Fleksibel";
      setSelectedOption(nextOption);
      setIsSpecificTime(Boolean(payload.isSpecificTime));
      setSelectedTime(String(payload.selectedTime || ""));

      const d = new Date(payload.dateISO || payload.date || new Date());
      if (!Number.isNaN(d.getTime())) {
        const normalized = startOfDay(d);
        setDate(isPastDay(normalized) ? startOfDay(new Date()) : normalized);
      } else {
        setDate(startOfDay(new Date()));
      }

      const lat = Number(payload?.picked?.lat);
      const lng = Number(payload?.picked?.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        setPicked({ lat, lng, label: String(payload?.picked?.label || "") });
        setAddress(String(payload.address || payload?.picked?.label || ""));
      } else {
        setPicked(null);
        setAddress(String(payload.address || ""));
      }

      setMediaAssets(normalizePickedAssets(payload.mediaAssets || []).slice(0, MAX_MEDIA));
      setShowDatePicker(false);
      return true;
    },
    [steps.length]
  );

  const clearDraft = useCallback(async () => {
    if (!draftKey) return;
    try {
      await AsyncStorage.removeItem(draftKey);
      setHasDraft(false);
    } catch {
      // no-op
    }
  }, [draftKey]);

  const onSaveDraft = useCallback(async () => {
    if (!draftKey) {
      return Alert.alert("Vent lidt", "Kladde kan gemmes, når din bruger er indlæst.");
    }
    if (!canSaveDraft) {
      return Alert.alert("Intet at gemme", "Udfyld mindst ét felt før du gemmer en kladde.");
    }

    try {
      setDraftBusy(true);
      await AsyncStorage.setItem(draftKey, JSON.stringify(buildDraftPayload()));
      setHasDraft(true);
      Alert.alert("Kladde gemt", "Du kan fortsætte senere, så længe du er i appen.");
    } catch (err) {
      console.error("Kunne ikke gemme kladde:", err);
      Alert.alert("Fejl", "Kunne ikke gemme kladden.");
    } finally {
      setDraftBusy(false);
    }
  }, [canSaveDraft, draftKey, buildDraftPayload]);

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

        const [boatsArr, servicesArr] = await Promise.all([
          uid ? getBoats(uid) : Promise.resolve([]),
          getAvailableServices().catch(() => []),
        ]);

        if (!alive) return;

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

  // MapPicker return
  useEffect(() => {
    const pl = route?.params?.pickedLocation;
    if (pl?.lat && pl?.lng) {
      setPicked(pl);
      if (pl?.label) setAddress(pl.label);
    }
  }, [route?.params?.pickedLocation]);

  // Kladde: check og evt. gendan ved åbning
  useEffect(() => {
    if (!draftKey || loading || draftPrompted) return;

    let cancelled = false;

    (async () => {
      try {
        const raw = await AsyncStorage.getItem(draftKey);
        if (cancelled) return;

        if (!raw) {
          setHasDraft(false);
          return;
        }

        let parsed = null;
        try {
          parsed = JSON.parse(raw);
        } catch {
          await AsyncStorage.removeItem(draftKey);
          setHasDraft(false);
          return;
        }

        if (!parsed || typeof parsed !== "object") {
          await AsyncStorage.removeItem(draftKey);
          setHasDraft(false);
          return;
        }

        setHasDraft(true);

        Alert.alert("Kladde fundet", "Vil du fortsætte fra din gemte kladde?", [
          {
            text: "Slet",
            style: "destructive",
            onPress: () => {
              clearDraft();
            },
          },
          { text: "Ikke nu", style: "cancel" },
          {
            text: "Hent kladde",
            onPress: () => {
              const ok = applyDraftPayload(parsed);
              if (!ok) {
                Alert.alert("Fejl", "Kunne ikke indlæse kladden.");
              }
            },
          },
        ]);
      } catch (err) {
        console.error("Kunne ikke læse kladde:", err);
      } finally {
        if (!cancelled) setDraftPrompted(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loading, draftPrompted, draftKey, applyDraftPayload, clearDraft]);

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

  const onPickService = (leaf) => {
    const id = String(leaf.id);
    if (serviceType === id) {
      setServiceType("");
      setServiceName("");
      return;
    }
    setServiceType(id);
    setServiceName(leaf.name);
  };

  // Geocode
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
    const start = picked ? { lat: picked.lat, lng: picked.lng } : undefined;
    navigation.navigate("MapPicker", { start, returnTo: "NewRequest" });
  }, [navigation, picked]);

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
        Alert.alert("Ugyldig dato", "Du kan ikke vælge en dato der er gået. Vælg i dag eller en fremtidig dato.");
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
        { options: ["Annuller", "Tag billede", "Tag video"], cancelButtonIndex: 0 },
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

  /* Validation */
  const validateStep = useCallback(
    (idx) => {
      if (idx === 0) return !!picked && !!boatId;
      if (idx === 1) return !!serviceType;

      if (idx === 2) {
        if (!budget) return false;

        // ✅ hvis dato-option, så må den ikke være i fortiden
        if (selectedOption !== "Fleksibel") {
          if (!date) return false;
          if (isPastDay(date)) return false;
        }

        // (valgfrit) hvis specifikt tidsrum kræves:
        if (isSpecificTime && !selectedTime) return false;

        return true;
      }

      return true;
    },
    [picked, boatId, serviceType, budget, selectedOption, date, isSpecificTime, selectedTime]
  );

  const next = () => {
    if (step === 0) {
      if (!picked) return Alert.alert("Tjek trin 1", "Vælg en placering (adresse eller kort).");

      if (boats.length === 0) {
        return Alert.alert(
          "Tilføj en båd",
          "For at oprette en serviceopgave skal du først tilføje en båd under “Mine både”.",
          [
            { text: "Annuller", style: "cancel" },
            { text: "Gå til Mine både", onPress: goToMyBoats },
          ]
        );
      }

      if (!boatId) return Alert.alert("Tjek trin 1", "Vælg en båd.");
    }

    if (!validateStep(step)) {
      if (step === 1) return Alert.alert("Tjek trin 2", "Vælg en service.");
      if (step === 2) {
        if (!budget) return Alert.alert("Tjek trin 3", "Angiv budget.");
        if (selectedOption !== "Fleksibel" && isPastDay(date)) {
          return Alert.alert("Tjek trin 3", "Du kan ikke vælge en dato der er gået. Vælg i dag eller frem.");
        }
        if (isSpecificTime && !selectedTime) return Alert.alert("Tjek trin 3", "Vælg et tidsrum.");
        return Alert.alert("Tjek trin 3", "Udfyld felterne.");
      }
    }

    if (step < steps.length - 1) setStep(step + 1);
  };

  const prev = () => {
    if (step > 0) setStep(step - 1);
  };

  const jumpBackTo = (idx) => {
    if (idx < step) setStep(idx);
  };

  const resetForm = () => {
    setStep(0);
    setServiceQuery("");
    setServiceType("");
    setServiceName("");
    setDescription("");
    setBudget("");
    setSelectedOption("Fleksibel");
    setIsSpecificTime(false);
    setSelectedTime("");
    setDate(startOfDay(new Date()));
    setShowDatePicker(false);
    setMediaAssets([]);
    setPicked(null);
    setAddress("");
  };

  /* Submit */
  const handleSave = async () => {
    if (!boatId) return Alert.alert("Fejl", "Vælg en båd først.");
    if (!serviceType) return Alert.alert("Fejl", "Vælg en service.");
    if (!budget) return Alert.alert("Fejl", "Indtast et budget.");
    if (!picked?.lat || !picked?.lng) return Alert.alert("Vælg placering", "Vælg en placering (adresse eller kort).");

    // ✅ blokér fortids-dato ved submit (double safety)
    if (selectedOption !== "Fleksibel") {
      if (isPastDay(date)) {
        return Alert.alert("Ugyldig dato", "Du kan ikke oprette en serviceopgave til en dato der er gået.");
      }
      if (isSpecificTime && !selectedTime) {
        return Alert.alert("Manglende tidsrum", "Vælg et tidsrum, når du har valgt “specifikt tidsrum”.");
      }
    }

    try {
      setSubmitting(true);

      const { data: uData, error: uErr } = await supabase.auth.getUser();
      if (uErr) throw uErr;

      const uid = uData?.user?.id;
      if (!uid) throw new Error("Ikke logget ind.");

      const location = {
        lat: picked.lat,
        lng: picked.lng,
        label: picked.label || "",
        geohash: geohashForLocation([picked.lat, picked.lng]),
      };

      const budgetInt = Number.parseInt(String(budget), 10);
      const normalizedBudget = Number.isFinite(budgetInt) ? budgetInt : null;

      // ✅ deadline = null hvis fleksibel, ellers startOfDay(dato)
      const deadlineISO =
        selectedOption === "Fleksibel" ? null : startOfDay(date).toISOString();

      const reqPayload = {
        service_type: serviceType,
        service_name: serviceName || null,
        description: description?.trim() || "",
        budget: normalizedBudget,
        deadline: deadlineISO,
        deadlineType: selectedOption,
        specificTime: isSpecificTime ? selectedTime : null,
        status: "open",
        image_url: null,
        location,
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

      Alert.alert("Succes", "Opgave oprettet!", [
        {
          text: "OK",
          onPress: () => {
            clearDraft();
            resetForm();
            navigation.navigate("OwnerRoot", { screen: "OwnerJobs" });
          },
        },
      ]);
    } catch (err) {
      console.error("Fejl ved oprettelse af request:", err);
      Alert.alert("Fejl", err?.message || "Kunne ikke oprette opgaven.");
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
      behavior={Platform.OS === "ios" ? "padding" : undefined}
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
              Udfyld trin for trin – så matcher vi dig med den rette mekaniker.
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
              const done = idx < step;
              const active = idx === step;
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

        {/* STEP 1 */}
        {step === 0 && (
          <>
            <View style={styles.card}>
              <SectionHeader icon="location-outline" title="Placering" />

              <Text style={styles.label}>Adresse</Text>
              <View style={styles.inputWrapper}>
                <View style={styles.inputRow}>
                  <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
                  <TextInput
                    placeholder="Fx Svanemøllehavnen, København"
                    value={address}
                    onChangeText={setAddress}
                    style={styles.input}
                    returnKeyType="done"
                  />
                </View>
              </View>

              <View style={styles.mapBtnRow}>
                <TouchableOpacity
                  onPress={geocodeAddress}
                  style={[styles.outlineBtn, styles.btnBig]}
                  activeOpacity={0.9}
                >
                  <View style={styles.btnRow}>
                    <Ionicons name="pin-outline" size={18} color={styles._iconPrimary.color} />
                    <Text style={styles.outlineBtnText}>Brug adressen</Text>
                  </View>
                </TouchableOpacity>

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

              {picked?.label ? (
                <View style={styles.pickedRow}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                  <Text style={styles.pickedLabel} numberOfLines={2}>
                    Valgt: {picked.label}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.card}>
              <SectionHeader icon="boat-outline" title="Båd" />

              {boats.length === 0 ? (
                <View style={styles.emptyBoatWrap}>
                  <Text style={styles.emptyBoatTitle}>Ingen både endnu</Text>
                  <Text style={styles.emptyBoatText}>
                    For at oprette en serviceopgave skal du først tilføje en båd under “Mine både”.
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
                <View style={styles.buttonGrid}>
                  {boats.map((b) => {
                    const active = boatId === b.id;
                    return (
                      <TouchableOpacity
                        key={b.id}
                        style={[styles.selectButton, active && styles.selectButtonSelected]}
                        onPress={() => setBoatId(b.id)}
                        activeOpacity={0.9}
                      >
                        <View style={styles.selectBtnRow}>
                          <Ionicons
                            name={active ? "boat" : "boat-outline"}
                            size={16}
                            color={active ? styles._iconOnPrimary.color : styles._iconPrimary.color}
                          />
                          <Text style={[styles.selectButtonText, active && styles.selectButtonTextSelected]}>
                            {b.name}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}

        {/* STEP 2 */}
        {step === 1 && (
          <View style={styles.card}>
            <SectionHeader icon="construct-outline" title="Service" />

            <View style={styles.inputWrapper}>
              <View style={styles.inputRow}>
                <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
                <TextInput
                  placeholder="Søg fx 'motor', 'polering'…"
                  value={serviceQuery}
                  onChangeText={setServiceQuery}
                  style={styles.input}
                  returnKeyType="search"
                />
              </View>
            </View>

            <View style={styles.buttonGrid}>
              {(filteredLeaves.length ? filteredLeaves : leaves).map((leaf) => {
                const active = serviceType === leaf.id;
                return (
                  <TouchableOpacity
                    key={leaf.id}
                    onPress={() => onPickService(leaf)}
                    style={[styles.selectButton, active && styles.selectButtonSelected]}
                    activeOpacity={0.9}
                  >
                    <View style={styles.selectBtnRow}>
                      <Ionicons
                        name={active ? "checkmark-circle" : "ellipse-outline"}
                        size={16}
                        color={active ? styles._iconOnPrimary.color : styles._iconMuted.color}
                      />
                      <Text style={[styles.selectButtonText, active && styles.selectButtonTextSelected]}>
                        {leaf.name}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {!!serviceType && (
              <View style={styles.selectedPill}>
                <Ionicons name="checkmark" size={16} color={styles._iconOnPrimary.color} />
                <Text style={styles.selectedPillText} numberOfLines={1}>
                  Valgt: {serviceName || serviceType}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* STEP 3 */}
        {step === 2 && (
          <View style={styles.card}>
            <SectionHeader icon="cash-outline" title="Budget & tid" />

            <Text style={styles.label}>Budget (DKK)</Text>
            <View style={styles.inputWrapper}>
              <View style={styles.inputRow}>
                <Ionicons name="cash-outline" size={18} color={styles._iconMuted.color} />
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  placeholder="Indtast budget"
                  value={budget}
                  onChangeText={(v) => setBudget(normalizeBudgetInput(v))}
                />
              </View>
            </View>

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
                  // ✅ vigtig: bloker fortid i selve pickeren
                  minimumDate={minDate}
                />
              </View>
            )}

            <View style={styles.checkboxContainer}>
              <Checkbox value={isSpecificTime} onValueChange={setIsSpecificTime} color={colors.primary} />
              <Text style={styles.checkboxLabel}>Det skal være et specifikt tidsrum</Text>
            </View>

            {isSpecificTime && (
              <View style={styles.timeRow}>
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
                      style={[styles.timeButton, active && styles.timeButtonSelected]}
                      onPress={() => setSelectedTime(t.label)}
                      activeOpacity={0.9}
                    >
                      <Ionicons name={t.icon} size={18} color={active ? colors.primary : styles._iconMuted.color} />
                      <Text style={[styles.timeLabel, active && styles.timeLabelActive]}>{t.label}</Text>
                      <Text style={styles.timeSub}>{t.sub}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* STEP 4 */}
        {step === 3 && (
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

            <View style={styles.card}>
              <SectionHeader icon="clipboard-outline" title="Opsummering" />

              <View style={styles.summaryItem}>
                <Ionicons name="boat-outline" size={16} color={styles._iconMuted.color} />
                <Text style={styles.summaryText}>
                  <Text style={styles.summaryLabel}>Båd:</Text> {boats.find((b) => b.id === boatId)?.name || "-"}
                </Text>
              </View>

              <View style={styles.summaryItem}>
                <Ionicons name="construct-outline" size={16} color={styles._iconMuted.color} />
                <Text style={styles.summaryText}>
                  <Text style={styles.summaryLabel}>Service:</Text> {serviceName || serviceType || "-"}
                </Text>
              </View>

              <View style={styles.summaryItem}>
                <Ionicons name="location-outline" size={16} color={styles._iconMuted.color} />
                <Text style={styles.summaryText} numberOfLines={2}>
                  <Text style={styles.summaryLabel}>Placering:</Text> {picked?.label || "-"}
                </Text>
              </View>

              <View style={styles.summaryItem}>
                <Ionicons name="cash-outline" size={16} color={styles._iconMuted.color} />
                <Text style={styles.summaryText}>
                  <Text style={styles.summaryLabel}>Budget:</Text>{" "}
                  {budget ? `${Number(budget).toLocaleString("da-DK")} kr.` : "-"}
                </Text>
              </View>

              <View style={styles.summaryItem}>
                <Ionicons name="calendar-outline" size={16} color={styles._iconMuted.color} />
                <Text style={styles.summaryText}>
                  <Text style={styles.summaryLabel}>Deadline:</Text>{" "}
                  {selectedOption === "Fleksibel"
                    ? "Fleksibel"
                    : `${selectedOption} ${date.toLocaleDateString("da-DK")}`}
                </Text>
              </View>

              <View style={styles.summaryItem}>
                <Ionicons name="attach-outline" size={16} color={styles._iconMuted.color} />
                <Text style={styles.summaryText}>
                  <Text style={styles.summaryLabel}>Vedhæftninger:</Text> {mediaAssets.length}
                </Text>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {/* Sticky wizard navigation */}
      <View style={styles.wizardNav}>
        <TouchableOpacity
          onPress={onSaveDraft}
          disabled={submitting || draftBusy || !canSaveDraft}
          style={[
            styles.wizardDraftBtn,
            (submitting || draftBusy || !canSaveDraft) && styles.wizardBtnDisabled,
          ]}
          activeOpacity={0.9}
        >
          <View style={styles.btnRow}>
            <Ionicons
              name={hasDraft ? "save" : "save-outline"}
              size={18}
              color={styles._iconPrimary.color}
            />
            <Text style={styles.wizardDraftBtnText}>
              {draftBusy ? "Gemmer kladde..." : hasDraft ? "Gem kladde igen" : "Gem kladde"}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.wizardMainRow}>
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

          {step === steps.length - 1 ? (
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
