import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useQuery } from "@tanstack/react-query";
import { geohashForLocation } from "geofire-common";

import { supabase } from "../../../supabase";
import DinghyAlert from "../../../services/DinghyAlert";
import { getBoats } from "../../../services/boatsService";
import {
  addRequest,
  buildWinterStorageRequestData,
  getServiceRequest,
  normalizeWinterStorageDetails,
  updateServiceRequestAsOwner,
} from "../../../services/requestsService";
import { searchAddressSuggestions } from "../../../services/maps/addressAutocomplete";
import { compressImage, compressVideo } from "../../../services/media/compress";
import { useSessionUserId } from "../../../stores/useSessionStore";
import RequestStepper from "./newRequest/RequestStepper";
import BoatStep from "./newRequest/steps/BoatStep";
import styles, { colors } from "../../../styles/boatowners/requests/newRequestStyles";
import {
  WINTER_STORAGE_ADD_ON_OPTIONS,
  WINTER_STORAGE_FILE_CATEGORIES,
  WINTER_STORAGE_INTAKE_METHODS,
  WINTER_STORAGE_RETURN_METHODS,
  WINTER_STORAGE_SERVICE_NAME,
  WINTER_STORAGE_STORAGE_TYPES,
  WINTER_STORAGE_WORKFLOW_STATUSES,
  getWinterStorageAddOnLabel,
  getWinterStorageFileCategoryLabel,
  getWinterStorageStatusLabel,
} from "../../../constants/winterStorage";

const REQUESTS_BUCKET = "requests";
const MAX_MEDIA = 10;
const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;
const STEPS = ["Båd & periode", "Opbevaring", "Service & tilvalg", "Pris & filer"];

function toFiniteOrNull(value) {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const next = Number(String(value).replace(",", "."));
  return Number.isFinite(next) ? next : null;
}

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function isPastDay(date) {
  return startOfDay(date).getTime() < startOfDay(new Date()).getTime();
}

function formatDateLong(date) {
  try {
    return new Intl.DateTimeFormat("da-DK", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return "";
  }
}

function compactAddressLabel(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const parts = raw
    .split(",")
    .map((part) => String(part || "").trim())
    .filter(Boolean);

  if (!parts.length) return raw;

  const first = parts[0] || "";
  const second = parts[1] || "";
  const street =
    /\d/.test(first) ? first : /^\d+[A-Za-z]?$/.test(second) ? `${first} ${second}`.trim() : first;

  let postalCity = "";
  for (let i = 0; i < parts.length; i += 1) {
    const token = parts[i];
    if (/^\d{3,5}\s+.+/.test(token)) {
      postalCity = token;
      break;
    }
    if (/^\d{3,5}$/.test(token)) {
      const next = parts[i + 1] || "";
      postalCity =
        next && !/^\d+$/.test(next) && !/^region\b/i.test(next) ? `${token} ${next}` : token;
      break;
    }
  }

  return [street, postalCity].filter(Boolean).join(", ") || raw;
}

function SectionHeader({ icon, title, subtitle }) {
  return (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionIconWrap}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {!!subtitle && <Text style={localStyles.sectionSubtitle}>{subtitle}</Text>}
      </View>
    </View>
  );
}

function guessExtFromUri(uri, fallback = "jpg") {
  const clean = String(uri || "").split("?")[0];
  const ext = (clean.split(".").pop() || "").toLowerCase();
  if (!ext || ext.includes("/")) return fallback;
  if (ext === "jpeg") return "jpg";
  return ext;
}

function contentTypeFromExt(ext) {
  const normalized = String(ext || "").toLowerCase();
  if (normalized === "jpg" || normalized === "jpeg") return "image/jpeg";
  if (normalized === "png") return "image/png";
  if (normalized === "webp") return "image/webp";
  if (normalized === "heic") return "image/heic";
  if (normalized === "mp4" || normalized === "m4v") return "video/mp4";
  if (normalized === "mov") return "video/quicktime";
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
  const uploadUri =
    type === "video" ? await compressVideo(asset.uri) : await compressImage(asset.uri);
  const ext = guessExtFromUri(uploadUri, type === "video" ? "mp4" : "jpg");
  const contentType = contentTypeFromExt(ext);
  const filePath = makeFilePath({ ownerId, requestId, ext });

  const response = await fetch(uploadUri);
  const arrayBuffer = await response.arrayBuffer();

  const { error } = await supabase.storage.from(REQUESTS_BUCKET).upload(filePath, arrayBuffer, {
    contentType,
    upsert: false,
    cacheControl: "3600",
  });

  if (error) throw error;

  return {
    path: filePath,
    type,
    category: asset.category || "storage",
    categoryLabel: getWinterStorageFileCategoryLabel(asset.category || "storage"),
    fileName: asset.fileName || asset.uri.split("/").pop() || "fil",
  };
}

function buildChoiceCardList(items, selectedKey, onSelect) {
  return (
    <View style={localStyles.choiceGrid}>
      {items.map((item) => {
        const active = selectedKey === item.key;
        return (
          <TouchableOpacity
            key={item.key}
            style={[localStyles.choiceCard, active && localStyles.choiceCardActive]}
            onPress={() => onSelect(item.key)}
            activeOpacity={0.88}
          >
            <Ionicons
              name={item.icon}
              size={22}
              color={active ? colors.primary : styles._iconMuted.color}
            />
            <Text style={[localStyles.choiceCardTitle, active && localStyles.choiceCardTitleActive]}>
              {item.label}
            </Text>
            <Text style={localStyles.choiceCardText}>{item.description}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function summarizeFiles(files) {
  return WINTER_STORAGE_FILE_CATEGORIES.map((category) => {
    const count = (Array.isArray(files) ? files : []).filter((file) => file.category === category.key).length;
    return {
      ...category,
      count,
    };
  }).filter((category) => category.count > 0);
}

export default function WinterStorageRequestScreen({ navigation, route }) {
  const ownerId = useSessionUserId();
  const jobId = route?.params?.jobId || null;
  const editing = Boolean(jobId);
  const scrollRef = useRef(null);
  const addressInputRef = useRef(null);

  const { data: boats = [] } = useQuery({
    queryKey: ["ownerBoats", ownerId],
    queryFn: () => getBoats(ownerId),
    enabled: !!ownerId,
    staleTime: 5 * 60 * 1000,
  });

  const [loading, setLoading] = useState(editing);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState(0);
  const [boatId, setBoatId] = useState("");
  const [boatSelectorOpen, setBoatSelectorOpen] = useState(false);

  const [title, setTitle] = useState(WINTER_STORAGE_SERVICE_NAME);
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState(() => startOfDay(new Date()));
  const [expectedEndDate, setExpectedEndDate] = useState(() => {
    const next = startOfDay(new Date());
    next.setMonth(next.getMonth() + 6);
    return next;
  });
  const [returnTiming, setReturnTiming] = useState("");
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const [storageType, setStorageType] = useState("indoor");
  const [intakeMethod, setIntakeMethod] = useState("customer_delivers");
  const [returnMethod, setReturnMethod] = useState("customer_pickup");
  const [haulOut, setHaulOut] = useState(false);
  const [launch, setLaunch] = useState(false);

  const [address, setAddress] = useState("");
  const [pickedLocation, setPickedLocation] = useState(null);
  const [addressInputFocused, setAddressInputFocused] = useState(false);
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [addressSuggestLoading, setAddressSuggestLoading] = useState(false);
  const [addressSuggestError, setAddressSuggestError] = useState("");

  const [serviceNote, setServiceNote] = useState("");
  const [repairsRequested, setRepairsRequested] = useState(false);
  const [repairsNote, setRepairsNote] = useState("");
  const [selectedAddOns, setSelectedAddOns] = useState([]);

  const [baseStoragePrice, setBaseStoragePrice] = useState("");
  const [logisticsPrice, setLogisticsPrice] = useState("");
  const [deposit, setDeposit] = useState("");
  const [haulOutFee, setHaulOutFee] = useState("");
  const [launchFee, setLaunchFee] = useState("");
  const [extraFeeLabel, setExtraFeeLabel] = useState("");
  const [extraFeeAmount, setExtraFeeAmount] = useState("");

  const [selectedFileCategory, setSelectedFileCategory] = useState("intake");
  const [existingFiles, setExistingFiles] = useState([]);
  const [pendingFiles, setPendingFiles] = useState([]);

  const pickedLocationTs = route?.params?._pickedTs;
  const pickedLocationParam = route?.params?.pickedLocation;

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [step]);

  useEffect(() => {
    if (!boats.length) return;
    if (boatId && boats.some((boat) => boat.id === boatId)) return;
    setBoatId(boats[0].id);
  }, [boats, boatId]);

  useEffect(() => {
    if (!pickedLocationParam) return;
    const lat = toFiniteOrNull(pickedLocationParam?.lat);
    const lng = toFiniteOrNull(pickedLocationParam?.lng);
    if (lat == null || lng == null) return;

    const label = String(pickedLocationParam?.label || "").trim();
    setPickedLocation({ lat, lng, label, geohash: geohashForLocation([lat, lng]) });
    setAddress(compactAddressLabel(label) || label);
    setAddressSuggestions([]);
    setAddressSuggestError("");
    navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
  }, [pickedLocationParam, pickedLocationTs, navigation]);

  useEffect(() => {
    if (!editing || !jobId) return;

    let alive = true;

    (async () => {
      try {
        setLoading(true);
        const request = await getServiceRequest(jobId);
        if (!alive || !request) return;

        const details = normalizeWinterStorageDetails(request);
        if (!details) {
          DinghyAlert.show("Ikke understøttet", "Denne opgave er ikke en vinteropbevaringsopgave.", {
            type: "info",
            onPress: () => navigation.goBack(),
          });
          return;
        }

        setBoatId(String(request?.boat_id || ""));
        setTitle(String(request?.title || WINTER_STORAGE_SERVICE_NAME));
        setDescription(String(request?.description || ""));

        if (details.dates.startDate) setStartDate(startOfDay(details.dates.startDate));
        if (details.dates.expectedEndDate) setExpectedEndDate(startOfDay(details.dates.expectedEndDate));
        setReturnTiming(details.dates.returnTiming || "");

        setStorageType(details.storageType || "indoor");
        setIntakeMethod(details.logistics.intakeMethod || "customer_delivers");
        setReturnMethod(details.logistics.returnMethod || "customer_pickup");
        setHaulOut(Boolean(details.logistics.haulOut));
        setLaunch(Boolean(details.logistics.launch));

        if (details.storageLocation) {
          setPickedLocation({
            ...details.storageLocation,
            geohash:
              details.storageLocation.geohash ||
              geohashForLocation([details.storageLocation.lat, details.storageLocation.lng]),
          });
          setAddress(compactAddressLabel(details.storageLocation.label) || details.storageLocation.label);
        }

        setServiceNote(details.services.serviceNote || "");
        setRepairsRequested(Boolean(details.services.repairsRequested));
        setRepairsNote(details.services.repairsNote || "");
        setSelectedAddOns(details.services.addOns || []);

        setBaseStoragePrice(details.pricing.baseStoragePrice != null ? String(details.pricing.baseStoragePrice) : "");
        setLogisticsPrice(details.pricing.logisticsPrice != null ? String(details.pricing.logisticsPrice) : "");
        setDeposit(details.pricing.deposit != null ? String(details.pricing.deposit) : "");

        const haulOutAmount = details.pricing.fees.find((item) => item.key === "haul_out")?.amount;
        const launchAmount = details.pricing.fees.find((item) => item.key === "launch")?.amount;
        const extraFee = details.pricing.fees.find((item) => item.key === "extra_fee");

        setHaulOutFee(haulOutAmount != null ? String(haulOutAmount) : "");
        setLaunchFee(launchAmount != null ? String(launchAmount) : "");
        setExtraFeeLabel(extraFee?.label || "");
        setExtraFeeAmount(extraFee?.amount != null ? String(extraFee.amount) : "");
        setExistingFiles(details.files || []);
      } catch (error) {
        console.error("Kunne ikke hente vinteropbevaring:", error);
        DinghyAlert.show("Fejl", error?.message || "Kunne ikke hente vinteropbevaringsopgaven.", {
          type: "danger",
          onPress: () => navigation.goBack(),
        });
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [editing, jobId, navigation]);

  useEffect(() => {
    const query = String(address || "").trim();
    if (query.length < ADDRESS_SUGGEST_MIN_QUERY) {
      setAddressSuggestions([]);
      setAddressSuggestLoading(false);
      setAddressSuggestError("");
      return undefined;
    }

    const timeoutId = setTimeout(async () => {
      try {
        setAddressSuggestLoading(true);
        setAddressSuggestError("");
        const results = await searchAddressSuggestions(query, {
          limit: 6,
          preferDenmark: true,
        });
        setAddressSuggestions(Array.isArray(results) ? results : []);
      } catch {
        setAddressSuggestions([]);
        setAddressSuggestError("Kunne ikke hente adresseforslag lige nu.");
      } finally {
        setAddressSuggestLoading(false);
      }
    }, ADDRESS_SUGGEST_DEBOUNCE_MS);

    return () => clearTimeout(timeoutId);
  }, [address]);

  const openMap = useCallback(() => {
    const label = String(pickedLocation?.label || address || "").trim();
    const lat = toFiniteOrNull(pickedLocation?.lat);
    const lng = toFiniteOrNull(pickedLocation?.lng);
    const start =
      lat != null && lng != null
        ? {
            lat,
            lng,
            label,
          }
        : undefined;

    navigation.navigate("MapPicker", {
      start,
      returnTo: route?.name,
      returnKey: route?.key,
    });
  }, [address, navigation, pickedLocation, route?.key, route?.name]);

  const applyAddressSuggestion = useCallback((suggestion) => {
    const lat = toFiniteOrNull(suggestion?.lat);
    const lng = toFiniteOrNull(suggestion?.lng);
    if (lat == null || lng == null) return false;

    const label =
      String(suggestion?.label || "").trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

    setAddress(compactAddressLabel(label) || label);
    setPickedLocation({
      lat,
      lng,
      label,
      geohash: geohashForLocation([lat, lng]),
    });
    setAddressSuggestions([]);
    setAddressSuggestError("");
    addressInputRef.current?.blur();
    return true;
  }, []);

  const toggleAddOn = useCallback((option) => {
    setSelectedAddOns((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      const exists = list.some((item) => item.key === option.key);
      if (exists) return list.filter((item) => item.key !== option.key);
      return [
        ...list,
        {
          key: option.key,
          label: option.label,
          enabled: true,
          price: null,
        },
      ];
    });
  }, []);

  const setAddOnPrice = useCallback((key, value) => {
    setSelectedAddOns((prev) =>
      prev.map((item) =>
        item.key === key
          ? {
              ...item,
              price: value,
            }
          : item
      )
    );
  }, []);

  const pickMediaFromLibrary = useCallback(async () => {
    const ImagePicker = require("expo-image-picker");
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til billeder og video.", {
        type: "warning",
      });
      return;
    }

    let result;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        allowsMultipleSelection: true,
        selectionLimit: MAX_MEDIA,
        quality: 0.7,
        base64: false,
        allowsEditing: false,
      });
    } catch {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        quality: 0.7,
        base64: false,
        allowsEditing: false,
      });
    }

    if (result?.canceled) return;

    setPendingFiles((prev) => {
      const next = [...prev];
      for (const asset of result?.assets || []) {
        if (!asset?.uri || next.some((file) => file.uri === asset.uri)) continue;
        next.push({
          uri: asset.uri,
          type: asset.type === "video" ? "video" : "image",
          fileName: asset.fileName || asset.uri.split("/").pop() || "fil",
          category: selectedFileCategory,
          categoryLabel: getWinterStorageFileCategoryLabel(selectedFileCategory),
        });
        if (next.length + existingFiles.length >= MAX_MEDIA) break;
      }
      return next;
    });
  }, [existingFiles.length, selectedFileCategory]);

  const openCameraMenu = useCallback(() => {
    const ImagePicker = require("expo-image-picker");

    const take = async (kind) => {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til kameraet.", {
          type: "warning",
        });
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes:
          kind === "video"
            ? ImagePicker.MediaTypeOptions.Videos
            : ImagePicker.MediaTypeOptions.Images,
        allowsEditing: kind !== "video",
        quality: 0.7,
        base64: false,
        videoMaxDuration: 30,
      });

      if (result?.canceled) return;

      setPendingFiles((prev) => [
        ...prev,
        ...(result?.assets || []).map((asset) => ({
          uri: asset.uri,
          type: kind === "video" ? "video" : "image",
          fileName: asset.fileName || asset.uri.split("/").pop() || "fil",
          category: selectedFileCategory,
          categoryLabel: getWinterStorageFileCategoryLabel(selectedFileCategory),
        })),
      ]);
    };

    DinghyAlert.custom({
      title: "Tilføj dokumentation",
      message: "Vælg hvordan du vil tilføje dokumentation til denne kategori.",
      actions: [
        { label: "Annuller", style: "cancel", onPress: () => {} },
        { label: "Tag billede", style: "primary", onPress: () => take("image") },
        { label: "Tag video", style: "primary", onPress: () => take("video") },
      ],
    });
  }, [selectedFileCategory]);

  const removeFile = useCallback((key, isExisting) => {
    if (isExisting) {
      setExistingFiles((prev) => prev.filter((file) => file.path !== key));
      return;
    }
    setPendingFiles((prev) => prev.filter((file) => file.uri !== key));
  }, []);

  const summaryFiles = useMemo(
    () => summarizeFiles([...existingFiles, ...pendingFiles]),
    [existingFiles, pendingFiles]
  );

  const pricingPreview = useMemo(() => {
    const fees = [];
    if (haulOut) {
      fees.push({ key: "haul_out", label: "Ophejsning", amount: haulOutFee });
    }
    if (launch) {
      fees.push({ key: "launch", label: "Søsætning", amount: launchFee });
    }
    if (String(extraFeeLabel || "").trim() || String(extraFeeAmount || "").trim()) {
      fees.push({ key: "extra_fee", label: extraFeeLabel, amount: extraFeeAmount });
    }

    return buildWinterStorageRequestData({
      title,
      description,
      startDate,
      expectedEndDate,
      returnTiming,
      storageType,
      intakeMethod,
      returnMethod,
      haulOut,
      launch,
      location: pickedLocation,
      serviceNote,
      repairsRequested,
      repairsNote,
      selectedAddOns,
      baseStoragePrice,
      logisticsPrice,
      deposit,
      fees,
      files: [...existingFiles, ...pendingFiles],
    }).payload.winter_storage.pricing;
  }, [
    baseStoragePrice,
    deposit,
    description,
    existingFiles,
    expectedEndDate,
    extraFeeAmount,
    extraFeeLabel,
    haulOut,
    haulOutFee,
    intakeMethod,
    launch,
    launchFee,
    logisticsPrice,
    pendingFiles,
    pickedLocation,
    repairsNote,
    repairsRequested,
    returnMethod,
    returnTiming,
    selectedAddOns,
    serviceNote,
    startDate,
    storageType,
    title,
  ]);

  const validateStep = useCallback(
    (index) => {
      if (index === 0) {
        if (!boatId) return false;
        if (isPastDay(startDate)) return false;
        if (expectedEndDate.getTime() < startDate.getTime()) return false;
        return true;
      }

      if (index === 1) {
        const hasCoords =
          toFiniteOrNull(pickedLocation?.lat) != null && toFiniteOrNull(pickedLocation?.lng) != null;
        return Boolean(storageType && intakeMethod && returnMethod && hasCoords);
      }

      return true;
    },
    [boatId, expectedEndDate, intakeMethod, pickedLocation?.lat, pickedLocation?.lng, returnMethod, startDate, storageType]
  );

  const next = useCallback(() => {
    if (!validateStep(step)) {
      if (step === 0) {
        return DinghyAlert.show("Tjek trin 1", "Vælg båd og en gyldig opbevaringsperiode.", {
          type: "info",
        });
      }

      return DinghyAlert.show(
        "Tjek trin 2",
        "Vælg opbevaringstype, logistik og bådens placering.",
        { type: "info" }
      );
    }

    setStep((prev) => Math.min(prev + 1, STEPS.length));
  }, [step, validateStep]);

  const prev = useCallback(() => setStep((prev) => Math.max(0, prev - 1)), []);

  const save = useCallback(async () => {
    if (!ownerId) {
      DinghyAlert.show("Fejl", "Du skal være logget ind for at gemme.", { type: "danger" });
      return;
    }
    if (!validateStep(0) || !validateStep(1)) {
      DinghyAlert.show("Mangler oplysninger", "Udfyld båd, periode, placering og logistik først.", {
        type: "info",
      });
      return;
    }

    const fees = [];
    if (haulOut) fees.push({ key: "haul_out", label: "Ophejsning", amount: haulOutFee });
    if (launch) fees.push({ key: "launch", label: "Søsætning", amount: launchFee });
    if (String(extraFeeLabel || "").trim() || String(extraFeeAmount || "").trim()) {
      fees.push({ key: "extra_fee", label: extraFeeLabel, amount: extraFeeAmount });
    }

    try {
      setSubmitting(true);

      const baseData = {
        title,
        description,
        startDate,
        expectedEndDate,
        returnTiming,
        storageType,
        intakeMethod,
        returnMethod,
        haulOut,
        launch,
        location: pickedLocation,
        serviceNote,
        repairsRequested,
        repairsNote,
        selectedAddOns,
        baseStoragePrice,
        logisticsPrice,
        deposit,
        fees,
        files: existingFiles,
      };

      let requestId = jobId;

      if (!editing) {
        requestId = await addRequest(ownerId, boatId, buildWinterStorageRequestData(baseData));
      }

      if (!requestId) throw new Error("Kunne ikke gemme vinteropbevaringsopgaven.");

      const uploadedPending = [];
      for (const asset of pendingFiles.slice(0, MAX_MEDIA)) {
        const uploaded = await uploadMediaToSupabase(asset, ownerId, requestId);
        if (uploaded?.path) uploadedPending.push(uploaded);
      }

      const finalFiles = [...existingFiles, ...uploadedPending];
      const firstImagePath = finalFiles.find((file) => file.type === "image")?.path ?? null;
      const finalPatch = buildWinterStorageRequestData({
        ...baseData,
        files: finalFiles,
      });

      await updateServiceRequestAsOwner({
        jobId: requestId,
        ownerId,
        patch: {
          ...finalPatch,
          boat_id: boatId,
          media: finalFiles,
          image_url: firstImagePath,
        },
      });

      DinghyAlert.show("Succes", editing ? "Vinteropbevaring opdateret." : "Vinteropbevaring oprettet.", {
        type: "success",
        onPress: () => {
          if (editing) {
            navigation.goBack();
            return;
          }
          navigation.navigate("OwnerRoot", { screen: "OwnerJobs" });
        },
      });
    } catch (error) {
      console.error("Fejl ved gem af vinteropbevaring:", error);
      DinghyAlert.show("Fejl", error?.message || "Kunne ikke gemme vinteropbevaringen.", {
        type: "danger",
      });
    } finally {
      setSubmitting(false);
    }
  }, [
    baseStoragePrice,
    boatId,
    deposit,
    description,
    editing,
    existingFiles,
    expectedEndDate,
    extraFeeAmount,
    extraFeeLabel,
    haulOut,
    haulOutFee,
    intakeMethod,
    jobId,
    launch,
    launchFee,
    logisticsPrice,
    navigation,
    ownerId,
    pendingFiles,
    pickedLocation,
    repairsNote,
    repairsRequested,
    returnMethod,
    returnTiming,
    selectedAddOns,
    serviceNote,
    startDate,
    storageType,
    title,
    validateStep,
  ]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const selectedBoatName = boats.find((boat) => boat.id === boatId)?.name || "—";
  const totalFiles = existingFiles.length + pendingFiles.length;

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
        <View style={styles.headerWrap}>
          <View style={styles.headerIcon}>
            <Ionicons name="snow-outline" size={22} color={colors.primary} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.header}>
              {editing ? "Redigér Vinteropbevaring" : "Opret Vinteropbevaring"}
            </Text>
            <Text style={styles.headerSub}>
              Dedikeret flow til opbevaringsperiode, logistik, priser og dokumentation.
            </Text>
          </View>
        </View>

        <View style={[styles.card, localStyles.infoCard]}>
          <View style={localStyles.infoRow}>
            <View style={localStyles.infoBadge}>
              <Ionicons name="sparkles-outline" size={16} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={localStyles.infoTitle}>Specialiseret opgavetype</Text>
              <Text style={localStyles.infoText}>
                Denne opgave gemmes stadig som en almindelig `service_request`, men med et separat
                vinter-payload og sin egen oplevelse.
              </Text>
            </View>
          </View>
        </View>

        <RequestStepper steps={STEPS} step={step} onJumpTo={(target) => target < step && setStep(target)} />

        {step === 0 && (
          <>
            <BoatStep
              SectionHeader={SectionHeader}
              boats={boats}
              boatId={boatId}
              boatSelectorOpen={boatSelectorOpen}
              setBoatId={setBoatId}
              setBoatSelectorOpen={setBoatSelectorOpen}
              goToMyBoats={() => navigation.navigate("OwnerBoats")}
            />

            <View style={styles.card}>
              <SectionHeader
                icon="calendar-outline"
                title="Periode & titel"
                subtitle="Hvornår starter og slutter opbevaringen?"
              />

              <View style={styles.inputWrapper}>
                <View style={styles.inputRow}>
                  <Ionicons name="create-outline" size={18} color={styles._iconMuted.color} />
                  <TextInput
                    style={styles.input}
                    value={title}
                    onChangeText={setTitle}
                    placeholder="Fx Vinteropbevaring 2026/27"
                    returnKeyType="done"
                  />
                </View>
              </View>

              <TouchableOpacity
                style={localStyles.dateCard}
                onPress={() => {
                  setShowStartPicker((prev) => !prev);
                  setShowEndPicker(false);
                }}
                activeOpacity={0.9}
              >
                <Text style={localStyles.dateLabel}>Startdato</Text>
                <Text style={localStyles.dateValue}>{formatDateLong(startDate)}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={localStyles.dateCard}
                onPress={() => {
                  setShowEndPicker((prev) => !prev);
                  setShowStartPicker(false);
                }}
                activeOpacity={0.9}
              >
                <Text style={localStyles.dateLabel}>Forventet slutdato</Text>
                <Text style={localStyles.dateValue}>{formatDateLong(expectedEndDate)}</Text>
              </TouchableOpacity>

              {showStartPicker && (
                <View style={localStyles.datePickerWrap}>
                  <DateTimePicker
                    value={startDate}
                    mode="date"
                    display={Platform.OS === "ios" ? "inline" : "default"}
                    minimumDate={startOfDay(new Date())}
                    onChange={(_, value) => {
                      setShowStartPicker(Platform.OS === "ios");
                      if (!value) return;
                      const next = startOfDay(value);
                      setStartDate(next);
                      if (expectedEndDate.getTime() < next.getTime()) {
                        const fallback = new Date(next);
                        fallback.setMonth(fallback.getMonth() + 6);
                        setExpectedEndDate(startOfDay(fallback));
                      }
                    }}
                  />
                </View>
              )}

              {showEndPicker && (
                <View style={localStyles.datePickerWrap}>
                  <DateTimePicker
                    value={expectedEndDate}
                    mode="date"
                    display={Platform.OS === "ios" ? "inline" : "default"}
                    minimumDate={startDate}
                    onChange={(_, value) => {
                      setShowEndPicker(Platform.OS === "ios");
                      if (!value) return;
                      setExpectedEndDate(startOfDay(value));
                    }}
                  />
                </View>
              )}

              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.input}
                  value={returnTiming}
                  onChangeText={setReturnTiming}
                  placeholder="Fx Leveres tilbage i uge 15"
                  returnKeyType="done"
                />
              </View>
              <Text style={styles.addressHintText}>
                Brug feltet til sæsonmål, ønsket tilbagelevering eller særlige timing-noter.
              </Text>
            </View>
          </>
        )}

        {step === 1 && (
          <>
            <View style={styles.card}>
              <SectionHeader
                icon="home-outline"
                title="Opbevaringstype"
                subtitle="Hvordan skal båden stå i vinterperioden?"
              />
              {buildChoiceCardList(WINTER_STORAGE_STORAGE_TYPES, storageType, setStorageType)}
            </View>

            <View style={styles.card}>
              <SectionHeader
                icon="swap-horizontal-outline"
                title="Logistik"
                subtitle="Hvordan kommer båden ind og ud af opbevaring?"
              />
              <Text style={localStyles.blockLabel}>Indlevering</Text>
              {buildChoiceCardList(WINTER_STORAGE_INTAKE_METHODS, intakeMethod, setIntakeMethod)}

              <Text style={[localStyles.blockLabel, { marginTop: 16 }]}>Tilbagelevering</Text>
              {buildChoiceCardList(WINTER_STORAGE_RETURN_METHODS, returnMethod, setReturnMethod)}

              <View style={localStyles.toggleRow}>
                <TouchableOpacity
                  style={[localStyles.toggleChip, haulOut && localStyles.toggleChipActive]}
                  onPress={() => setHaulOut((prev) => !prev)}
                  activeOpacity={0.88}
                >
                  <Ionicons
                    name={haulOut ? "checkmark-circle" : "ellipse-outline"}
                    size={16}
                    color={haulOut ? colors.primary : styles._iconMuted.color}
                  />
                  <Text style={[localStyles.toggleChipText, haulOut && localStyles.toggleChipTextActive]}>
                    Kræver ophejsning
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[localStyles.toggleChip, launch && localStyles.toggleChipActive]}
                  onPress={() => setLaunch((prev) => !prev)}
                  activeOpacity={0.88}
                >
                  <Ionicons
                    name={launch ? "checkmark-circle" : "ellipse-outline"}
                    size={16}
                    color={launch ? colors.primary : styles._iconMuted.color}
                  />
                  <Text style={[localStyles.toggleChipText, launch && localStyles.toggleChipTextActive]}>
                    Inkluderer søsætning
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.card}>
              <SectionHeader
                icon="location-outline"
                title="Bådens placering"
                subtitle="Hvor står båden, når vinteropbevaringen starter?"
              />

              <View style={styles.inputWrapper}>
                <View style={styles.inputRow}>
                  <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
                  <TextInput
                    ref={addressInputRef}
                    value={address}
                    onChangeText={(text) => {
                      setAddress(text);
                      setAddressInputFocused(true);
                      if (pickedLocation && text.trim() !== String(pickedLocation.label || "").trim()) {
                        setPickedLocation(null);
                      }
                    }}
                    style={styles.input}
                    placeholder="Søg efter adresse"
                    returnKeyType="done"
                    autoCorrect={false}
                    autoCapitalize="none"
                    selection={!addressInputFocused && pickedLocation ? { start: 0, end: 0 } : undefined}
                    onFocus={() => setAddressInputFocused(true)}
                    onBlur={() => setAddressInputFocused(false)}
                  />
                </View>
              </View>
              <Text style={styles.addressHintText}>
                Brug adresse-API'et eller vælg placering direkte på kortet.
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
                  {addressSuggestions.map((item, index) => (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        styles.addressSuggestionRow,
                        index === addressSuggestions.length - 1 && styles.addressSuggestionRowLast,
                      ]}
                      onPress={() => applyAddressSuggestion(item)}
                      activeOpacity={0.9}
                    >
                      <View style={styles.addressSuggestionIconWrap}>
                        <Ionicons name="location-outline" size={15} color={styles._iconPrimary.color} />
                      </View>
                      <View style={styles.addressSuggestionTextWrap}>
                        <Text style={styles.addressSuggestionTitle} numberOfLines={1}>
                          {item.shortLabel || item.label}
                        </Text>
                        {!!item.secondaryLabel && (
                          <Text style={styles.addressSuggestionSubtitle} numberOfLines={1}>
                            {item.secondaryLabel}
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}

              <TouchableOpacity onPress={openMap} style={[styles.primaryBtn, styles.btnBig]} activeOpacity={0.9}>
                <View style={styles.btnRow}>
                  <Ionicons name="map-outline" size={18} color={styles._iconOnPrimary.color} />
                  <Text style={styles.primaryBtnText}>
                    {pickedLocation ? "Redigér på kort" : "Vælg på kort"}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </>
        )}

        {step === 2 && (
          <>
            <View style={styles.card}>
              <SectionHeader
                icon="construct-outline"
                title="Service & reparation"
                subtitle="Tilvalg og ønsker under opbevaringen."
              />

              <Text style={localStyles.blockLabel}>Tilvalgsydelser</Text>
              <View style={localStyles.addOnWrap}>
                {WINTER_STORAGE_ADD_ON_OPTIONS.map((option) => {
                  const selected = selectedAddOns.some((item) => item.key === option.key);
                  return (
                    <TouchableOpacity
                      key={option.key}
                      style={[localStyles.addOnChip, selected && localStyles.addOnChipActive]}
                      onPress={() => toggleAddOn(option)}
                      activeOpacity={0.88}
                    >
                      <Ionicons
                        name={selected ? "checkmark-circle" : "add-circle-outline"}
                        size={16}
                        color={selected ? colors.primary : styles._iconMuted.color}
                      />
                      <Text style={[localStyles.addOnChipText, selected && localStyles.addOnChipTextActive]}>
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {selectedAddOns.length > 0 && (
                <View style={{ marginTop: 10, gap: 10 }}>
                  {selectedAddOns.map((item) => (
                    <View key={item.key} style={localStyles.lineItemCard}>
                      <Text style={localStyles.lineItemTitle}>{item.label || getWinterStorageAddOnLabel(item.key)}</Text>
                      <View style={styles.inputWrapper}>
                        <View style={styles.inputRow}>
                          <Ionicons name="cash-outline" size={18} color={styles._iconMuted.color} />
                          <TextInput
                            style={styles.input}
                            value={item.price == null ? "" : String(item.price)}
                            onChangeText={(value) => setAddOnPrice(item.key, value)}
                            keyboardType="numeric"
                            placeholder="Pris (valgfrit)"
                          />
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <TouchableOpacity
                style={[localStyles.toggleChip, localStyles.toggleChipStandalone, repairsRequested && localStyles.toggleChipActive]}
                onPress={() => setRepairsRequested((prev) => !prev)}
                activeOpacity={0.88}
              >
                <Ionicons
                  name={repairsRequested ? "checkmark-circle" : "ellipse-outline"}
                  size={16}
                  color={repairsRequested ? colors.primary : styles._iconMuted.color}
                />
                <Text style={[localStyles.toggleChipText, repairsRequested && localStyles.toggleChipTextActive]}>
                  Reparationer må gerne udføres under opbevaringen
                </Text>
              </TouchableOpacity>

              <View style={styles.inputWrapper}>
                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  value={serviceNote}
                  onChangeText={setServiceNote}
                  placeholder="Beskriv serviceønsker, adgangsforhold eller særlige instrukser"
                  multiline
                />
              </View>

              {repairsRequested && (
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={[styles.input, styles.inputMultiline]}
                    value={repairsNote}
                    onChangeText={setRepairsNote}
                    placeholder="Hvilke reparationer må udføres eller vurderes?"
                    multiline
                  />
                </View>
              )}
            </View>
          </>
        )}

        {step === 3 && (
          <>
            <View style={styles.card}>
              <SectionHeader
                icon="cash-outline"
                title="Prismodul"
                subtitle="Struktureret prisoversigt til vinteropbevaringen."
              />

              {[
                { key: "base", label: "Grundpris for opbevaring", value: baseStoragePrice, setter: setBaseStoragePrice },
                { key: "logistics", label: "Logistikpris", value: logisticsPrice, setter: setLogisticsPrice },
                { key: "deposit", label: "Depositum", value: deposit, setter: setDeposit },
              ].map((field) => (
                <View key={field.key} style={styles.inputWrapper}>
                  <View style={styles.inputRow}>
                    <Ionicons name="cash-outline" size={18} color={styles._iconMuted.color} />
                    <TextInput
                      style={styles.input}
                      value={field.value}
                      onChangeText={field.setter}
                      keyboardType="numeric"
                      placeholder={field.label}
                    />
                  </View>
                </View>
              ))}

              {haulOut && (
                <View style={styles.inputWrapper}>
                  <View style={styles.inputRow}>
                    <Ionicons name="arrow-up-circle-outline" size={18} color={styles._iconMuted.color} />
                    <TextInput
                      style={styles.input}
                      value={haulOutFee}
                      onChangeText={setHaulOutFee}
                      keyboardType="numeric"
                      placeholder="Pris for ophejsning"
                    />
                  </View>
                </View>
              )}

              {launch && (
                <View style={styles.inputWrapper}>
                  <View style={styles.inputRow}>
                    <Ionicons name="arrow-down-circle-outline" size={18} color={styles._iconMuted.color} />
                    <TextInput
                      style={styles.input}
                      value={launchFee}
                      onChangeText={setLaunchFee}
                      keyboardType="numeric"
                      placeholder="Pris for søsætning"
                    />
                  </View>
                </View>
              )}

              <View style={localStyles.feeRow}>
                <View style={[styles.inputWrapper, localStyles.feeLabelWrap]}>
                  <TextInput
                    style={styles.input}
                    value={extraFeeLabel}
                    onChangeText={setExtraFeeLabel}
                    placeholder="Ekstra gebyrnavn"
                  />
                </View>
                <View style={[styles.inputWrapper, localStyles.feeAmountWrap]}>
                  <TextInput
                    style={styles.input}
                    value={extraFeeAmount}
                    onChangeText={setExtraFeeAmount}
                    keyboardType="numeric"
                    placeholder="Beløb"
                  />
                </View>
              </View>

              <View style={localStyles.pricingPreview}>
                <Text style={localStyles.pricingPreviewTitle}>Estimat uden depositum</Text>
                <Text style={localStyles.pricingPreviewValue}>
                  {pricingPreview.total_estimate != null
                    ? `${new Intl.NumberFormat("da-DK").format(pricingPreview.total_estimate)} kr.`
                    : "Ikke angivet"}
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <SectionHeader
                icon="documents-outline"
                title="Filer & kategorier"
                subtitle="Dokumentation gemmes med fase-kategori i payload og media."
              />

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={localStyles.fileCategoryRow}
              >
                {WINTER_STORAGE_FILE_CATEGORIES.map((category) => {
                  const active = selectedFileCategory === category.key;
                  return (
                    <TouchableOpacity
                      key={category.key}
                      style={[localStyles.fileCategoryChip, active && localStyles.fileCategoryChipActive]}
                      onPress={() => setSelectedFileCategory(category.key)}
                      activeOpacity={0.88}
                    >
                      <Ionicons
                        name={category.icon}
                        size={15}
                        color={active ? colors.primary : styles._iconMuted.color}
                      />
                      <Text
                        style={[
                          localStyles.fileCategoryChipText,
                          active && localStyles.fileCategoryChipTextActive,
                        ]}
                      >
                        {category.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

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

              {summaryFiles.length > 0 && (
                <View style={localStyles.fileSummaryWrap}>
                  {summaryFiles.map((category) => (
                    <View key={category.key} style={localStyles.fileSummaryChip}>
                      <Text style={localStyles.fileSummaryChipText}>
                        {category.label}: {category.count}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {[...existingFiles, ...pendingFiles].map((file) => {
                const isExisting = Boolean(file.path);
                const key = isExisting ? file.path : file.uri;
                return (
                  <View key={key} style={styles.attachmentRow}>
                    <View style={localStyles.fileIconWrap}>
                      <Ionicons
                        name={file.type === "video" ? "videocam-outline" : "document-outline"}
                        size={20}
                        color={styles._iconPrimary.color}
                      />
                    </View>
                    <View style={styles.attachmentMeta}>
                      <Text style={styles.attachmentTitle} numberOfLines={1}>
                        {file.fileName || "Fil"}
                      </Text>
                      <Text style={styles.attachmentSub}>
                        {file.categoryLabel || getWinterStorageFileCategoryLabel(file.category)}
                        {isExisting ? " • Allerede gemt" : " • Klar til upload"}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => removeFile(key, isExisting)} activeOpacity={0.85}>
                      <Text style={styles.removeText}>Fjern</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {step === STEPS.length && (
          <>
            <View style={styles.summaryPageHero}>
              <View style={styles.summaryPageIconWrap}>
                <Ionicons name="snow-outline" size={36} color={colors.primary} />
              </View>
              <Text style={styles.summaryPageTitle}>Klar til vinteropbevaring</Text>
              <Text style={styles.summaryPageSub}>
                Gennemgå de vigtigste oplysninger før du gemmer.
              </Text>
            </View>

            <View style={styles.summaryPageCard}>
              <Text style={styles.summaryPageSection}>Båd & periode</Text>
              <View style={styles.summaryPageRow}>
                <Ionicons name="boat-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>{selectedBoatName}</Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="calendar-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {formatDateLong(startDate)} → {formatDateLong(expectedEndDate)}
                </Text>
              </View>
              {!!returnTiming && (
                <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                  <Ionicons name="time-outline" size={15} color={styles._iconPrimary.color} />
                  <Text style={styles.summaryPageValue}>{returnTiming}</Text>
                </View>
              )}
            </View>

            <View style={styles.summaryPageCard}>
              <Text style={styles.summaryPageSection}>Opbevaring</Text>
              <View style={styles.summaryPageRow}>
                <Ionicons name="home-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {WINTER_STORAGE_STORAGE_TYPES.find((item) => item.key === storageType)?.label}
                </Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="swap-horizontal-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {WINTER_STORAGE_INTAKE_METHODS.find((item) => item.key === intakeMethod)?.label} ·{" "}
                  {WINTER_STORAGE_RETURN_METHODS.find((item) => item.key === returnMethod)?.label}
                </Text>
              </View>
              {!!pickedLocation?.label && (
                <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                  <Ionicons name="location-outline" size={15} color={styles._iconPrimary.color} />
                  <Text style={styles.summaryPageValue} numberOfLines={2}>
                    {compactAddressLabel(pickedLocation.label) || pickedLocation.label}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.summaryPageCard}>
              <Text style={styles.summaryPageSection}>Service & økonomi</Text>
              <View style={styles.summaryPageRow}>
                <Ionicons name="construct-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {selectedAddOns.length > 0
                    ? selectedAddOns.map((item) => item.label || getWinterStorageAddOnLabel(item.key)).join(", ")
                    : "Ingen tilvalg"}
                </Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="cash-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {pricingPreview.total_estimate != null
                    ? `${new Intl.NumberFormat("da-DK").format(pricingPreview.total_estimate)} kr.`
                    : "Pris ikke angivet"}
                </Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="documents-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {totalFiles} fil{totalFiles === 1 ? "" : "er"}
                </Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="time-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  Status starter som {getWinterStorageStatusLabel(WINTER_STORAGE_WORKFLOW_STATUSES.CREATED).toLowerCase()}
                </Text>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <View style={styles.wizardNav}>
        <View style={styles.wizardRow}>
          <TouchableOpacity
            onPress={prev}
            disabled={step === 0 || submitting}
            style={[styles.wizardBtn, (step === 0 || submitting) && styles.wizardBtnDisabled]}
            activeOpacity={0.9}
          >
            <View style={styles.btnRow}>
              <Ionicons name="arrow-back-outline" size={18} color={styles._iconText.color} />
              <Text style={styles.wizardBtnText}>Tilbage</Text>
            </View>
          </TouchableOpacity>

          {step === STEPS.length ? (
            <TouchableOpacity
              onPress={save}
              disabled={submitting}
              style={[
                styles.wizardBtn,
                styles.wizardBtnPrimary,
                submitting && styles.wizardBtnDisabled,
              ]}
              activeOpacity={0.9}
            >
              <View style={styles.btnRow}>
                <Ionicons name="checkmark-circle-outline" size={18} color={styles._iconOnPrimary.color} />
                <Text style={[styles.wizardBtnText, styles.wizardBtnTextPrimary]}>
                  {submitting ? "Gemmer..." : editing ? "Gem ændringer" : "Gem vinteropbevaring"}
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

const localStyles = StyleSheet.create({
  infoCard: {
    marginTop: -2,
  },
  infoRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },
  infoBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  infoTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900",
  },
  infoText: {
    marginTop: 4,
    color: colors.muted,
    lineHeight: 18,
    fontWeight: "600",
    fontSize: 12,
  },
  sectionSubtitle: {
    marginTop: 2,
    color: colors.muted,
    lineHeight: 17,
    fontSize: 12,
    fontWeight: "700",
  },
  dateCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
  },
  dateLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  dateValue: {
    marginTop: 4,
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
  },
  datePickerWrap: {
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    overflow: "hidden",
  },
  choiceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  choiceCard: {
    width: "48%",
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    padding: 14,
    gap: 6,
  },
  choiceCardActive: {
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
  },
  choiceCardTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 13,
    lineHeight: 18,
  },
  choiceCardTitleActive: {
    color: colors.primary,
  },
  choiceCardText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
  },
  blockLabel: {
    marginBottom: 10,
    color: colors.text,
    fontSize: 13,
    fontWeight: "900",
  },
  toggleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 14,
  },
  toggleChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
  },
  toggleChipStandalone: {
    marginTop: 14,
    alignSelf: "flex-start",
  },
  toggleChipActive: {
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
  },
  toggleChipText: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 13,
  },
  toggleChipTextActive: {
    color: colors.primary,
  },
  addOnWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  addOnChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
  },
  addOnChipActive: {
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
  },
  addOnChipText: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 13,
  },
  addOnChipTextActive: {
    color: colors.primary,
  },
  lineItemCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    backgroundColor: "#FBFDFF",
  },
  lineItemTitle: {
    marginBottom: 8,
    color: colors.text,
    fontWeight: "900",
    fontSize: 13,
  },
  feeRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
  feeLabelWrap: {
    flex: 1.5,
  },
  feeAmountWrap: {
    flex: 1,
  },
  pricingPreview: {
    marginTop: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#F8FBFF",
    padding: 14,
  },
  pricingPreviewTitle: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  pricingPreviewValue: {
    marginTop: 4,
    color: colors.text,
    fontSize: 18,
    fontWeight: "900",
  },
  fileCategoryRow: {
    gap: 10,
    paddingBottom: 8,
  },
  fileCategoryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#FFFFFF",
  },
  fileCategoryChipActive: {
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
  },
  fileCategoryChipText: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 12,
  },
  fileCategoryChipTextActive: {
    color: colors.primary,
  },
  fileSummaryWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
    marginBottom: 8,
  },
  fileSummaryChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  fileSummaryChipText: {
    color: colors.primary,
    fontWeight: "800",
    fontSize: 12,
  },
  fileIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
});
