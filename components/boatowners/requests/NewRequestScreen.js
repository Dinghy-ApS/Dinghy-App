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
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";

import { supabase } from "../../../supabase";
import { getBoats } from "../../../services/boatsService";
import { addRequest } from "../../../services/requestsService";
import { getAvailableServices } from "../../../services/providersService";

import styles, { colors } from "../../../styles/boatowners/requests/newRequestStyles";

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
   Finder en parent navigator der HAR routeName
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
   Upload helpers (Expo/RN safe)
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
  // images
  if (e === "jpg" || e === "jpeg") return "image/jpeg";
  if (e === "png") return "image/png";
  if (e === "webp") return "image/webp";
  if (e === "heic") return "image/heic";

  // video
  if (e === "mp4" || e === "m4v") return "video/mp4";
  if (e === "mov") return "video/quicktime";

  return "application/octet-stream";
}

function makeFilePath({ ownerId, requestId, ext }) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${ownerId}/${requestId}/${Date.now()}_${rand}.${ext}`;
}

/**
 * ✅ Returnér { path, type } hvor path er STORAGE PATH (ikke url)
 * ✅ Blob/arrayBuffer upload (undgår base64 memory issues på iOS)
 */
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
   UI helpers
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

    // -----------------------------
  // Stepper (track + fill)
  // -----------------------------
  const DOT_SIZE = 32; // skal matche styles.progressDot width/height
  const [stepperWidth, setStepperWidth] = useState(0);

  const usableTrackWidth = useMemo(() => {
    // Track går fra center af første dot til center af sidste dot
    return Math.max(0, stepperWidth - DOT_SIZE);
  }, [stepperWidth]);

  const fillWidth = useMemo(() => {
    if (steps.length <= 1) return 0;
    const t = step / (steps.length - 1);
    const w = usableTrackWidth * t;
    return Math.min(usableTrackWidth, Math.max(0, w));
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
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);

  // ✅ flere medier (billeder+video)
  const [mediaAssets, setMediaAssets] = useState([]); // [{ uri, type: 'image'|'video' }]

  // Placering
  const [picked, setPicked] = useState(null); // { lat, lng, label }
  const [address, setAddress] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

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

  /**
   * ✅ Gå til Mine både (OwnerBoats)
   * Robust ift. nesting: find en parent navigator der faktisk har route "OwnerBoats"
   */
  const goToMyBoats = useCallback(() => {
    const navWithBoats = findNavigatorWithRoute(navigation, "OwnerBoats");
    if (navWithBoats) {
      navWithBoats.navigate("OwnerBoats", { from: "NewRequest" });
      return;
    }

    // fallback (hvis route findes i samme navigator men routeNames ikke er tilgængelig af en eller anden grund)
    navigation.navigate("OwnerBoats", { from: "NewRequest" });
  }, [navigation]);

  // Init: hent bruger + både + service-katalog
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

  /* Refresh boats når man kommer tilbage (efter BoatForm) */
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

  /* MapPicker return */
  useEffect(() => {
    const pl = route?.params?.pickedLocation;
    if (pl?.lat && pl?.lng) {
      setPicked(pl);
      if (pl?.label) setAddress(pl.label);
    }
  }, [route?.params?.pickedLocation]);

  /* Leaves (services) */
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
  
    // Hvis man trykker på den samme igen -> fjern valg
    if (serviceType === id) {
      setServiceType("");
      setServiceName("");
      return;
    }
  
    // Ellers vælg ny
    setServiceType(id);
    setServiceName(leaf.name);
  };

  /* Geocode adresse */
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

  /* Dato */
  const onChangeDate = (event, selectedDate) => {
    if (selectedDate) setDate(selectedDate);
    if (Platform.OS !== "ios") setShowDatePicker(false);
  };

  /* Medier: galleri (images+video, multiple) */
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
        quality: 0.7, // kun billeder
        base64: false,
        allowsEditing: false,
      });

      if (!result.canceled) addAssets(result.assets || []);
    } catch {
      // Fallback hvis multi-select ikke understøttes på device
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        quality: 0.7,
        base64: false,
        allowsEditing: false,
      });

      if (!result.canceled) addAssets(result.assets || []);
    }
  }, [addAssets]);

  /* Medier: tag billede */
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

  /* Medier: tag video */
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

  /* Kamera-menu (iOS ActionSheet / Android Alert) */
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

  /* Validation */
  const validateStep = (idx) => {
    if (idx === 0) return !!picked && !!boatId;
    if (idx === 1) return !!serviceType;
    if (idx === 2) return !!budget && (selectedOption === "Fleksibel" || !!date);
    return true;
  };

  const next = () => {
    // ✅ Special-case step 1: bedre UX når der mangler båd
    if (step === 0) {
      if (!picked) {
        return Alert.alert("Tjek trin 1", "Vælg en placering (adresse eller kort).");
      }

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

      if (!boatId) {
        return Alert.alert("Tjek trin 1", "Vælg en båd.");
      }
    }

    if (!validateStep(step)) {
      if (step === 1) return Alert.alert("Tjek trin 2", "Vælg en service.");
      if (step === 2) return Alert.alert("Tjek trin 3", "Angiv budget og evt. dato.");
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
    setDate(new Date());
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
    if (!picked?.lat || !picked?.lng) {
      return Alert.alert("Vælg placering", "Vælg en placering (adresse eller kort).");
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

      const deadlineISO = selectedOption === "Fleksibel" ? null : new Date(date).toISOString();

      const reqPayload = {
        service_type: serviceType,
        service_name: serviceName || null,
        description: description?.trim() || "",
        budget: normalizedBudget,
        deadline: deadlineISO,
        deadlineType: selectedOption,
        specificTime: isSpecificTime ? selectedTime : null,
        status: "open",
        image_url: null, // (valgfrit) første billede
        location,
      };

      const requestId = await addRequest(uid, boatId, reqPayload);
      if (!requestId) throw new Error("Kunne ikke få requestId tilbage fra addRequest.");

      // Upload medier (sekventielt for stabilitet)
      let uploaded = [];
      if (mediaAssets.length > 0) {
        for (const a of mediaAssets.slice(0, MAX_MEDIA)) {
          const up = await uploadMediaToSupabase(a, uid, requestId);
          if (up?.path) uploaded.push(up);
        }

        // Gem i samme række (service_requests.media)
        const { error: updMediaErr } = await supabase
          .from("service_requests")
          .update({ media: uploaded })
          .eq("id", requestId);

        if (updMediaErr) throw updMediaErr;

        // Backwards compatibility: gem første billede i image_url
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
        {/* Track + fill bagved dots (pointerEvents så den ikke stjæler tryk) */}
        <View pointerEvents="none" style={styles.progressTrack} />
        <View pointerEvents="none" style={[styles.progressFill, { width: fillWidth }]} />

        {/* Dots + labels */}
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
                  keyboardType="numeric"
                  placeholder="Indtast budget"
                  value={budget}
                  onChangeText={setBudget}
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
                      setShowDatePicker(option !== "Fleksibel");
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

            {showDatePicker && <DateTimePicker value={date} mode="date" display="default" onChange={onChangeDate} />}

            {selectedOption !== "Fleksibel" && (
              <View style={styles.dateBadge}>
                <Ionicons name="calendar-outline" size={16} color={styles._iconPrimary.color} />
                <Text style={styles.dateBadgeText}>
                  {selectedOption === "Før Dato" ? "Senest: " : "Dato: "}
                  {date.toLocaleDateString("da-DK")}
                </Text>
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
    </KeyboardAvoidingView>
  );
}
