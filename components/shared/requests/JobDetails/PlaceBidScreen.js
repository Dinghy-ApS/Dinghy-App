// components/shared/requests/JobDetails/PlaceBidScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";

import { placeBid, updateBid } from "../../../../services/requestsService";
import { captureBidReceived } from "../../../../lib/analytics";
import DinghyAlert from "../../../../services/DinghyAlert";
import { BidSchema, extractZodErrors } from "../../../../lib/schemas/bidSchema";
import { supabase } from "../../../../supabase";
import { searchAddressSuggestions } from "../../../../services/maps/addressAutocomplete";
import { normalizeTransportMode } from "../../../../constants/transportModes";

/* ─── helpers ─── */
const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : null;

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  return toNum(v);
}
function haversineKm(aLat, aLng, bLat, bLng) {
  const lat1 = toNum(aLat);
  const lon1 = toNum(aLng);
  const lat2 = toNum(bLat);
  const lon2 = toNum(bLng);
  if ([lat1, lon1, lat2, lon2].some((v) => v == null)) return null;
  if (
    (Math.abs(lat1) < 0.000001 && Math.abs(lon1) < 0.000001) ||
    (Math.abs(lat2) < 0.000001 && Math.abs(lon2) < 0.000001)
  )
    return null;
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))).toFixed(1));
}

function normalizeAddressTokens(label) {
  return String(label || "")
    .split(",")
    .map((part) => String(part || "").trim())
    .filter(Boolean);
}

function dedupeTokens(tokens) {
  const out = [];
  const seen = new Set();
  for (const token of tokens) {
    const normalized = String(token || "").trim().toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(String(token).trim());
  }
  return out;
}

function formatPrettyAddress(label) {
  const tokens = dedupeTokens(normalizeAddressTokens(label));
  if (!tokens.length) return { streetLine: "", postalCityLine: "", countryLine: "", lines: [] };

  const postalCombinedIdx = tokens.findIndex((token) => /^\d{3,5}\s+.+/.test(token));
  const postalIdx =
    postalCombinedIdx >= 0 ? postalCombinedIdx : tokens.findIndex((token) => /^\d{3,5}$/.test(token));

  let streetLine = "";
  let postalCityLine = "";

  if (postalCombinedIdx >= 0) {
    postalCityLine = tokens[postalCombinedIdx];
  } else if (postalIdx >= 0) {
    const postCode = tokens[postalIdx];
    const city = String(tokens[postalIdx + 1] || "").trim();
    postalCityLine =
      city && !/^\d+$/.test(city) && !/^region\b/i.test(city) ? `${postCode} ${city}` : postCode;
  }

  const beforePostal = postalIdx >= 0 ? tokens.slice(0, postalIdx) : tokens.slice(0, 2);
  const first = String(beforePostal[0] || "").trim();
  const second = String(beforePostal[1] || "").trim();

  if (/\d/.test(first)) {
    streetLine = first;
  } else if (/^\d+[A-Za-z]?$/.test(second)) {
    streetLine = `${first} ${second}`.trim();
  } else {
    streetLine = first;
  }

  let countryLine = "";
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const token = tokens[i];
    if (!token || /^\d/.test(token) || /^region\b/i.test(token)) continue;
    const lower = token.toLowerCase();
    if (streetLine && lower === streetLine.toLowerCase()) continue;
    if (postalCityLine && lower === postalCityLine.toLowerCase()) continue;
    countryLine = token;
    break;
  }

  const lines = [streetLine, postalCityLine, countryLine].filter(Boolean);
  return {
    streetLine,
    postalCityLine,
    countryLine,
    lines: lines.length ? lines : tokens.slice(0, 3),
  };
}

const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;

/* ─── SectionCard ─── */
function SectionCard({ icon, title, children, style }) {
  return (
    <View style={[ss.card, style]}>
      <View style={ss.cardHeader}>
        <View style={ss.cardIconWrap}>
          <Ionicons name={icon} size={18} color={C.primary} />
        </View>
        <Text style={ss.cardTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

/* ─── BidAddon (transport / materialer) ─── */
function BidAddon({ label, icon, value, onChangeValue, saving, error }) {
  const enabled = String(value || "").trim() !== "" || value === "__enabled";
  const [open, setOpen] = useState(!!value && String(value).trim() !== "");

  // sync open state if value populated from outside (pre-fill)
  useEffect(() => {
    if (value && String(value).trim() !== "") setOpen(true);
  }, []);

  const toggle = () => {
    if (saving) return;
    if (open) {
      setOpen(false);
      onChangeValue("");
    } else {
      setOpen(true);
    }
  };

  return (
    <View style={ss.addonWrap}>
      <TouchableOpacity style={ss.addonToggle} onPress={toggle} activeOpacity={0.8} disabled={saving}>
        <View style={[ss.addonCheck, open && ss.addonCheckActive]}>
          {open && <Ionicons name="checkmark" size={12} color="#fff" />}
        </View>
        <Ionicons name={icon} size={16} color={open ? C.primary : C.muted} />
        <Text style={[ss.addonLabel, open && ss.addonLabelActive]}>{label}</Text>
      </TouchableOpacity>
      {open && (
        <>
          <TextInput
            style={ss.addonInput}
            placeholder={`${label} (DKK)`}
            keyboardType="numeric"
            value={value === "__enabled" ? "" : value}
            onChangeText={onChangeValue}
            editable={!saving}
            returnKeyType="done"
          />
          {!!error && <Text style={ss.fieldError}>{error}</Text>}
        </>
      )}
    </View>
  );
}

/* ─── LiveTotal ─── */
function LiveTotal({ priceType, fixedPrice, hourlyRate, estimatedHours, transportCost, materialsCost }) {
  const base =
    priceType === "hourly"
      ? Number(hourlyRate || 0) * Number(estimatedHours || 0)
      : Number(fixedPrice || 0);
  const transport = Number(transportCost || 0);
  const materials = Number(materialsCost || 0);
  const total = base + transport + materials;

  const hasExtras = transport > 0 || materials > 0;
  const hasTotal = total > 0;
  if (!hasTotal) return null;

  const rows = [];
  if (priceType === "hourly" && base > 0) {
    rows.push({
      label: `${Number(hourlyRate || 0).toLocaleString("da-DK")} kr/t × ${Number(estimatedHours || 0)} t`,
      value: DKK(base),
    });
  } else if (priceType === "fixed" && base > 0) {
    rows.push({ label: "Fast pris", value: DKK(base) });
  }
  if (transport > 0) rows.push({ label: "Transport", value: DKK(transport) });
  if (materials > 0) rows.push({ label: "Materialer", value: DKK(materials) });

  return (
    <View style={ss.totalBox}>
      {rows.map((r, i) => (
        <View key={i} style={ss.totalLineRow}>
          <Text style={ss.totalLineLabel}>{r.label}</Text>
          <Text style={ss.totalLineValue}>{r.value}</Text>
        </View>
      ))}
      {(hasExtras || priceType === "hourly") && rows.length > 1 && (
        <View style={[ss.totalLineRow, ss.totalSumRow]}>
          <Text style={ss.totalSumLabel}>I alt</Text>
          <Text style={ss.totalSumValue}>{DKK(total)}</Text>
        </View>
      )}
    </View>
  );
}

/* ──────────────────────────────────────────────────────── */
export default function PlaceBidScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();

  const {
    jobId,
    bidId,
    uid,
    jobTitle,
    transportMode,
    locationLabel,
    ownerDeliversBoat,
    ownerDeliveryDistanceKm,
    jobLat,
    jobLng,
    initialPriceType = "fixed",
    initialFixedPrice = "",
    initialHourlyRate = "",
    initialEstimatedHours = "",
    initialTransportCost = "",
    initialMaterialsCost = "",
    initialMessage = "",
    initialDeliveryAddress = "",
    initialDeliveryLat = null,
    initialDeliveryLng = null,
    initialDeliveryLabel = "",
  } = route.params ?? {};

  const isUpdate = !!bidId;
  const normalizedTransportMode = normalizeTransportMode(transportMode);
  const requiresHoist = normalizedTransportMode === "sailing";

  /* ─── Stripe gate ─── */
  const [chargesEnabled, setChargesEnabled] = useState(null); // null = loading
  useEffect(() => {
    if (!uid) return;
    supabase
      .from("providers")
      .select("charges_enabled")
      .eq("profile_id", uid)
      .maybeSingle()
      .then(({ data }) => {
        setChargesEnabled(data?.charges_enabled ?? false);
      })
      .catch(() => setChargesEnabled(false));
  }, [uid]);

  /* ─── form state ─── */
  const [priceType, setPriceType] = useState(initialPriceType);
  const [fixedPrice, setFixedPrice] = useState(initialFixedPrice);
  const [hourlyRate, setHourlyRate] = useState(initialHourlyRate);
  const [estimatedHours, setEstimatedHours] = useState(initialEstimatedHours);
  const [transportCost, setTransportCost] = useState(initialTransportCost);
  const [materialsCost, setMaterialsCost] = useState(initialMaterialsCost);
  const [message, setMessage] = useState(initialMessage);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  /* ─── delivery address state ─── */
  const [deliveryLocation, setDeliveryLocation] = useState(
    initialDeliveryLat && initialDeliveryLng
      ? { lat: initialDeliveryLat, lng: initialDeliveryLng, label: initialDeliveryLabel || "" }
      : null
  );
  const [deliveryAddress, setDeliveryAddress] = useState(initialDeliveryAddress);
  const [deliverySuggestions, setDeliverySuggestions] = useState([]);
  const [deliverySuggestLoading, setDeliverySuggestLoading] = useState(false);
  const [deliverySuggestError, setDeliverySuggestError] = useState("");

  const deliveryInputRef = useRef(null);
  const suppressSuggestRef = useRef(false);
  const suggestReqRef = useRef(0);

  /* ─── address suggestions ─── */
  useEffect(() => {
    const q = String(deliveryAddress || "").trim();
    if (suppressSuggestRef.current) {
      suppressSuggestRef.current = false;
      return;
    }
    if (q.length < ADDRESS_SUGGEST_MIN_QUERY) {
      setDeliverySuggestions([]);
      setDeliverySuggestLoading(false);
      setDeliverySuggestError("");
      return;
    }
    const reqId = ++suggestReqRef.current;
    setDeliverySuggestLoading(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchAddressSuggestions(q, { limit: 6, preferDenmark: true });
        if (suggestReqRef.current !== reqId) return;
        setDeliverySuggestions(results);
      } catch {
        if (suggestReqRef.current !== reqId) return;
        setDeliverySuggestions([]);
        setDeliverySuggestError("Kunne ikke hente adresseforslag.");
      } finally {
        if (suggestReqRef.current === reqId) setDeliverySuggestLoading(false);
      }
    }, ADDRESS_SUGGEST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [deliveryAddress]);

  /* handle map picker return */
  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;
  useEffect(() => {
    if (!pickedLocation) return;
    const lat = toFiniteOrNull(pickedLocation?.lat ?? pickedLocation?.latitude);
    const lng = toFiniteOrNull(pickedLocation?.lng ?? pickedLocation?.longitude);
    if (lat == null || lng == null) return;
    const label = String(pickedLocation?.label || "").trim();
    suppressSuggestRef.current = true;
    setDeliveryAddress(label);
    setDeliveryLocation({ lat, lng, label });
    setDeliverySuggestions([]);
    navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
  }, [pickedTs, pickedLocation]);

  const applyDeliverySuggestion = useCallback((s) => {
    const lat = toFiniteOrNull(s?.lat);
    const lng = toFiniteOrNull(s?.lng);
    if (lat == null || lng == null) return false;
    const label = String(s?.label || "").trim();
    suppressSuggestRef.current = true;
    setDeliveryAddress(label);
    setDeliveryLocation({ lat, lng, label });
    setDeliverySuggestions([]);
    setDeliverySuggestError("");
    deliveryInputRef.current?.blur();
    return true;
  }, []);

  const resolveDeliveryAddress = useCallback(
    async (q) => {
      const exact = deliverySuggestions.find(
        (s) => String(s?.label || "").trim().toLowerCase() === q.toLowerCase()
      );
      if (exact) {
        const lat = toFiniteOrNull(exact?.lat);
        const lng = toFiniteOrNull(exact?.lng);
        if (lat != null && lng != null)
          return { lat, lng, label: String(exact?.label || q).trim() };
      }
      try {
        const top = await searchAddressSuggestions(q, { limit: 1, preferDenmark: true });
        const best = top?.[0];
        const lat = toFiniteOrNull(best?.lat);
        const lng = toFiniteOrNull(best?.lng);
        if (lat != null && lng != null)
          return { lat, lng, label: String(best?.label || q).trim() };
      } catch {}
      try {
        const results = await Location.geocodeAsync(q);
        if (!results?.length) return null;
        const lat = toFiniteOrNull(results[0]?.latitude);
        const lng = toFiniteOrNull(results[0]?.longitude);
        if (lat == null || lng == null) return null;
        return { lat, lng, label: q };
      } catch {
        return null;
      }
    },
    [deliverySuggestions]
  );

  const openDeliveryMap = useCallback(() => {
    const start = deliveryLocation
      ? { lat: deliveryLocation.lat, lng: deliveryLocation.lng, label: deliveryLocation.label || "" }
      : undefined;
    navigation.navigate("MapPicker", {
      start,
      returnTo: route?.name,
      returnKey: route?.key,
    });
  }, [navigation, route?.name, route?.key, deliveryLocation]);

  /* ─── submit ─── */
  const onSubmit = useCallback(async () => {
    if (!uid || !jobId) return;

    if (!chargesEnabled) {
      DinghyAlert.show("Bankkonto mangler", "Du skal tilknytte din bankkonto via Stripe, inden du kan sende bud. Gå til Profil → Udbetalinger.", { type: "danger" });
      return;
    }

    const bidValidation = BidSchema.safeParse({
      priceType,
      fixedPrice,
      hourlyRate,
      estimatedHours,
      transportCost: ownerDeliversBoat ? "" : transportCost,
      materialsCost,
      message,
    });

    if (!bidValidation.success) {
      setErrors(extractZodErrors(bidValidation.error));
      return;
    }
    setErrors({});

    let deliveryLocationPayload = null;
    let deliveryDistanceKmPayload = null;

    if (ownerDeliversBoat) {
      let nextLoc = deliveryLocation;
      let toLat = toNum(nextLoc?.lat);
      let toLng = toNum(nextLoc?.lng);

      if ((toLat == null || toLng == null) && String(deliveryAddress || "").trim()) {
        const resolved = await resolveDeliveryAddress(deliveryAddress);
        if (resolved && applyDeliverySuggestion(resolved)) {
          nextLoc = resolved;
          toLat = toNum(resolved.lat);
          toLng = toNum(resolved.lng);
        }
      }

      if (toLat == null || toLng == null) {
        DinghyAlert.confirm(
          "Vælg afleveringslokation",
          "Bådejeren afleverer båden. Vælg hvor båden skal afleveres, før du sender dit bud.",
          { confirmLabel: "Vælg på kort", cancelLabel: "Ikke nu", onConfirm: openDeliveryMap }
        );
        return;
      }

      const distanceKm = haversineKm(toNum(jobLat), toNum(jobLng), toLat, toLng);
      if (ownerDeliveryDistanceKm != null && distanceKm != null && distanceKm > ownerDeliveryDistanceKm) {
        DinghyAlert.show(
          "Lokation for langt væk",
          `Bådejeren afleverer max ${Math.round(ownerDeliveryDistanceKm)} km. Din lokation er ca. ${distanceKm.toFixed(1)} km. Vælg en tættere lokation.`,
          { type: "warning", onPress: openDeliveryMap }
        );
        return;
      }

      deliveryLocationPayload = {
        lat: toLat,
        lng: toLng,
        label: String(nextLoc?.label || deliveryAddress || "").trim(),
      };
      deliveryDistanceKmPayload = distanceKm;
    }

    setSaving(true);
    try {
      const bidPricing = {
        priceType,
        fixedPrice,
        hourlyRate,
        estimatedHours,
        transportCost: ownerDeliversBoat ? "" : transportCost,
        materialsCost,
      };

      if (isUpdate) {
        await updateBid({
          bidId,
          uid,
          ...bidPricing,
          message,
          deliveryLocation: ownerDeliversBoat ? deliveryLocationPayload : null,
          deliveryDistanceKm: ownerDeliversBoat ? deliveryDistanceKmPayload : null,
        });
      } else {
        await placeBid({
          jobId,
          uid,
          ...bidPricing,
          message,
          deliveryLocation: ownerDeliversBoat ? deliveryLocationPayload : null,
          deliveryDistanceKm: ownerDeliversBoat ? deliveryDistanceKmPayload : null,
        });

        const transportInt = ownerDeliversBoat ? 0 : Math.max(0, Math.round(Number(transportCost || 0)) || 0);
        const materialsInt = Math.max(0, Math.round(Number(materialsCost || 0)) || 0);
        const base = priceType === "hourly"
          ? Math.round(parseInt(String(hourlyRate || "").replace(/[^\d]/g, ""), 10) * parseFloat(String(estimatedHours || "").replace(",", ".")))
          : parseInt(String(fixedPrice || "").replace(/[^\d]/g, ""), 10);
        captureBidReceived({ job_id: jobId, provider_id: uid, amount: (base || 0) + transportInt + materialsInt });
      }
      navigation.goBack();
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke sende bud. Prøv igen.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [
    uid, jobId, bidId, isUpdate, priceType, fixedPrice, hourlyRate, estimatedHours,
    transportCost, materialsCost, message, ownerDeliversBoat, ownerDeliveryDistanceKm,
    jobLat, jobLng, deliveryLocation, deliveryAddress,
    resolveDeliveryAddress, applyDeliverySuggestion, openDeliveryMap,
    chargesEnabled,
  ]);

  useEffect(() => {
    if (ownerDeliversBoat && transportCost) {
      setTransportCost("");
    }
  }, [ownerDeliversBoat, transportCost]);

  /* ─── render ─── */
  const prettyJobAddress = useMemo(() => formatPrettyAddress(locationLabel), [locationLabel]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.bg }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      {/* Top bar */}
      <View style={[ss.topBar, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity style={ss.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.85}>
          <Ionicons name="chevron-back" size={20} color={C.text} />
        </TouchableOpacity>
        <View style={ss.topBarTextWrap}>
          <Text style={ss.topEyebrow}>{isUpdate ? "Rediger tilbud" : "Nyt tilbud"}</Text>
          <Text style={ss.topTitle}>{isUpdate ? "Opdater dit bud" : "Afgiv dit bud"}</Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[ss.scroll, { paddingBottom: insets.bottom + 110 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={ss.heroCard}>
          <Text style={ss.heroLabel}>Opgave</Text>
          <Text style={ss.heroTitle} numberOfLines={3}>{jobTitle || "Opgave"}</Text>

          {!!prettyJobAddress.lines.length && (
            <View style={ss.heroMetaRow}>
              <Ionicons name="location-outline" size={15} color={C.primary} />
              <View style={ss.heroMetaTextWrap}>
                {prettyJobAddress.lines.map((line, idx) => (
                  <Text key={`${line}-${idx}`} style={ss.heroMetaText}>
                    {line}
                  </Text>
                ))}
              </View>
            </View>
          )}

          <Text style={ss.heroBody}>
            {ownerDeliversBoat
              ? "Sæt en tydelig pris og vælg, hvor bådejeren kan aflevere båden."
              : "Sæt en tydelig pris og skriv gerne en kort besked til bådejeren."}
          </Text>

          {requiresHoist ? (
            <View style={ss.heroWarning}>
              <View style={ss.heroWarningIconWrap}>
                <Ionicons name="warning-outline" size={16} color="#C2410C" />
              </View>
              <View style={ss.heroWarningTextWrap}>
                <Text style={ss.heroWarningTitle}>Kræver ophejsning</Text>
                <Text style={ss.heroWarningText}>
                  Bådejeren sejler båden til mekanikeren. Indregn ophejsning og håndtering i dit bud, hvis det er nødvendigt.
                </Text>
              </View>
            </View>
          ) : null}

          {ownerDeliversBoat && Number.isFinite(Number(ownerDeliveryDistanceKm)) ? (
            <View style={ss.heroNotice}>
              <Ionicons name="car-outline" size={15} color={C.primary} />
              <Text style={ss.heroNoticeText}>
                Aflevering op til {Math.round(Number(ownerDeliveryDistanceKm))} km fra bådens lokation.
              </Text>
            </View>
          ) : null}
        </View>

        {/* Delivery location (owner delivers) */}
        {ownerDeliversBoat && (
          <SectionCard icon="location-outline" title="Afleveringslokation" style={{ marginBottom: 12 }}>
            <Text style={ss.hintText}>
              Bådejeren afleverer båden. Angiv hvor du ønsker den afleveret.
            </Text>
            <View style={ss.deliveryInputRow}>
              <Ionicons name="search-outline" size={16} color={C.primary} />
              <TextInput
                ref={deliveryInputRef}
                style={ss.deliveryInput}
                placeholder="Skriv afleveringsadresse"
                value={deliveryAddress}
                onChangeText={(t) => {
                  setDeliveryAddress(t);
                  setDeliverySuggestError("");
                  if (deliveryLocation && t.trim() !== (deliveryLocation?.label || "").trim())
                    setDeliveryLocation(null);
                  if (!t.trim()) setDeliverySuggestions([]);
                }}
                editable={!saving}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="done"
              />
            </View>
            <Text style={ss.hintText}>
              Skriv adresse og vælg et forslag, eller vælg placering direkte på kortet.
            </Text>

            {deliverySuggestLoading && (
              <View style={ss.suggestStateRow}>
                <ActivityIndicator size="small" color={C.primary} />
                <Text style={ss.suggestStateText}>Søger adresser…</Text>
              </View>
            )}
            {!!deliverySuggestError && <Text style={ss.errorText}>{deliverySuggestError}</Text>}
            {deliverySuggestions.length > 0 && (
              <View style={ss.suggestionsList}>
                {deliverySuggestions.map((item, idx) => (
                  <TouchableOpacity
                    key={item.id ?? idx}
                    style={[ss.suggestionRow, idx === deliverySuggestions.length - 1 && ss.suggestionRowLast]}
                    onPress={() => applyDeliverySuggestion(item)}
                    activeOpacity={0.85}
                    disabled={saving}
                  >
                    <Ionicons name="location-outline" size={14} color={C.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={ss.suggestionTitle} numberOfLines={1}>{item.shortLabel || item.label}</Text>
                      {item.secondaryLabel && (
                        <Text style={ss.suggestionSub} numberOfLines={1}>{item.secondaryLabel}</Text>
                      )}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={ss.deliveryActions}>
              <TouchableOpacity
                style={ss.deliveryMapBtn}
                onPress={openDeliveryMap}
                disabled={saving}
                activeOpacity={0.85}
              >
                <Ionicons name="map-outline" size={15} color="#fff" />
                <Text style={ss.deliveryMapBtnText}>
                  {deliveryLocation ? "Redigér på kort" : "Vælg på kort"}
                </Text>
              </TouchableOpacity>
            </View>
          </SectionCard>
        )}

        {/* Prismodel */}
        <SectionCard icon="pricetag-outline" title="Prismodel" style={{ marginBottom: 12 }}>
          {/* Toggle */}
          <View style={ss.toggle}>
            <TouchableOpacity
              style={[ss.toggleBtn, priceType === "fixed" && ss.toggleBtnActive]}
              onPress={() => !saving && setPriceType("fixed")}
              activeOpacity={0.85}
            >
              <Ionicons
                name="pricetag-outline"
                size={14}
                color={priceType === "fixed" ? "#fff" : C.muted}
              />
              <Text style={[ss.toggleTxt, priceType === "fixed" && ss.toggleTxtActive]}>Fast pris</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[ss.toggleBtn, priceType === "hourly" && ss.toggleBtnActive]}
              onPress={() => !saving && setPriceType("hourly")}
              activeOpacity={0.85}
            >
              <Ionicons
                name="time-outline"
                size={14}
                color={priceType === "hourly" ? "#fff" : C.muted}
              />
              <Text style={[ss.toggleTxt, priceType === "hourly" && ss.toggleTxtActive]}>Timepris</Text>
            </TouchableOpacity>
          </View>

          {/* Fixed price */}
          {priceType === "fixed" && (
            <>
              <TextInput
                style={[ss.input, !!errors.fixedPrice && ss.inputError]}
                placeholder="Fast pris (DKK)"
                keyboardType="numeric"
                value={fixedPrice}
                onChangeText={(v) => { setFixedPrice(v); setErrors((e) => ({ ...e, fixedPrice: undefined })); }}
                editable={!saving}
                returnKeyType="done"
              />
              {!!errors.fixedPrice && <Text style={ss.fieldError}>{errors.fixedPrice}</Text>}
            </>
          )}

          {/* Hourly */}
          {priceType === "hourly" && (
            <>
              <TextInput
                style={[ss.input, !!errors.hourlyRate && ss.inputError]}
                placeholder="Timepris (DKK/time)"
                keyboardType="numeric"
                value={hourlyRate}
                onChangeText={(v) => { setHourlyRate(v); setErrors((e) => ({ ...e, hourlyRate: undefined })); }}
                editable={!saving}
                returnKeyType="next"
              />
              {!!errors.hourlyRate && <Text style={ss.fieldError}>{errors.hourlyRate}</Text>}
              <TextInput
                style={[ss.input, !!errors.estimatedHours && ss.inputError]}
                placeholder="Estimeret antal timer"
                keyboardType="decimal-pad"
                value={estimatedHours}
                onChangeText={(v) => { setEstimatedHours(v); setErrors((e) => ({ ...e, estimatedHours: undefined })); }}
                editable={!saving}
                returnKeyType="done"
              />
              {!!errors.estimatedHours && <Text style={ss.fieldError}>{errors.estimatedHours}</Text>}
              {!!hourlyRate && !!estimatedHours && Number(hourlyRate) > 0 && Number(estimatedHours) > 0 && (
                <Text style={ss.estimateText}>
                  Estimeret arbejdspris: {DKK(Math.round(Number(hourlyRate) * Number(estimatedHours)))}
                </Text>
              )}
            </>
          )}
        </SectionCard>

        {/* Tillæg */}
        <SectionCard icon="add-circle-outline" title="Tillæg (valgfrit)" style={{ marginBottom: 12 }}>
          <Text style={ss.hintText}>
            {ownerDeliversBoat
              ? "Tilføj materialer hvis relevant."
              : "Tilføj transport eller materialer hvis relevant."}
          </Text>
          {!ownerDeliversBoat ? (
            <BidAddon
              label="Transport-tillæg"
              icon="car-outline"
              value={transportCost}
              onChangeValue={(v) => { setTransportCost(v); setErrors((e) => ({ ...e, transportCost: undefined })); }}
              saving={saving}
              error={errors.transportCost}
            />
          ) : null}
          <BidAddon
            label="Materialer"
            icon="construct-outline"
            value={materialsCost}
            onChangeValue={(v) => { setMaterialsCost(v); setErrors((e) => ({ ...e, materialsCost: undefined })); }}
            saving={saving}
            error={errors.materialsCost}
          />
        </SectionCard>

        {/* Samlet (kun hvis noget er udfyldt) */}
        <LiveTotal
          priceType={priceType}
          fixedPrice={fixedPrice}
          hourlyRate={hourlyRate}
          estimatedHours={estimatedHours}
          transportCost={ownerDeliversBoat ? "" : transportCost}
          materialsCost={materialsCost}
        />

        {/* Besked */}
        <SectionCard icon="chatbubble-ellipses-outline" title="Besked til ejeren (valgfrit)">
          <TextInput
            style={[ss.input, ss.inputMultiline]}
            placeholder="Beskriv dit bud, din erfaring med lignende opgaver, eller stil spørgsmål til ejeren…"
            multiline
            numberOfLines={4}
            value={message}
            onChangeText={setMessage}
            editable={!saving}
          />
        </SectionCard>
      </ScrollView>

      {/* Bottom bar */}
      {chargesEnabled === false && (
        <View style={{
          marginHorizontal: 16,
          marginBottom: 8,
          backgroundColor: "#FFF7ED",
          borderWidth: 1,
          borderColor: "#FED7AA",
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingVertical: 10,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}>
          <Ionicons name="warning-outline" size={16} color="#EA580C" />
          <Text style={{ flex: 1, fontSize: 12, fontWeight: "700", color: "#7C2D12", lineHeight: 17 }}>
            Tilknyt din bankkonto for at sende bud (Profil → Udbetalinger)
          </Text>
        </View>
      )}
      <View style={[ss.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity
          style={[ss.submitBtn, (saving || chargesEnabled === false) && ss.submitBtnDisabled]}
          onPress={onSubmit}
          disabled={saving || chargesEnabled === false}
          activeOpacity={0.9}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="paper-plane-outline" size={18} color="#fff" />
              <Text style={ss.submitTxt}>{isUpdate ? "Opdater bud" : "Send bud"}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

/* ─── colors ─── */
const C = {
  primary: "#0A84FF",
  bg: "#F5F8FB",
  text: "#0F172A",
  muted: "#64748B",
  border: "#D2DBE4",
  white: "#FFFFFF",
  chipBg: "#EFF6FF",
  chipBorder: "#BFDBFE",
  success: "#16A34A",
};

/* ─── styles ─── */
const ss = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: C.bg,
  },
  topBarTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  topEyebrow: {
    fontSize: 11,
    fontWeight: "900",
    color: C.muted,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  topTitle: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: "900",
    color: C.text,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
      android: { elevation: 2 },
    }),
  },

  scroll: { paddingHorizontal: 16, paddingTop: 6 },

  heroCard: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: "#D8E4EF",
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
      android: { elevation: 2 },
    }),
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: "900",
    color: C.primary,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  heroTitle: {
    marginTop: 8,
    fontWeight: "900",
    fontSize: 22,
    lineHeight: 28,
    color: C.text,
  },
  heroMetaRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  heroMetaTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroMetaText: {
    color: "#1E293B",
    fontWeight: "700",
    fontSize: 14,
    lineHeight: 19,
  },
  heroBody: {
    marginTop: 12,
    color: C.muted,
    fontWeight: "700",
    fontSize: 14,
    lineHeight: 20,
  },
  heroNotice: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  heroNoticeText: {
    flex: 1,
    color: "#0F3F75",
    fontWeight: "700",
    fontSize: 13,
    lineHeight: 18,
  },
  heroWarning: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  heroWarningIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#FFEDD5",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  heroWarningTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroWarningTitle: {
    color: "#9A3412",
    fontWeight: "900",
    fontSize: 13,
  },
  heroWarningText: {
    color: "#7C2D12",
    fontWeight: "700",
    fontSize: 13,
    lineHeight: 18,
  },

  card: {
    backgroundColor: C.white,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#D8E4EF",
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
      android: { elevation: 2 },
    }),
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 },
  cardIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: C.chipBg,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 15, fontWeight: "900", color: C.text },

  hintText: { color: C.muted, fontWeight: "700", fontSize: 13, marginBottom: 12 },

  toggle: { flexDirection: "row", gap: 8, marginBottom: 12 },
  toggleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: C.border,
  },
  toggleBtnActive: { backgroundColor: C.primary, borderColor: C.primary },
  toggleTxt: { fontWeight: "800", color: C.muted, fontSize: 14 },
  toggleTxtActive: { color: "#fff" },

  input: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: C.text,
    marginBottom: 10,
  },
  inputMultiline: {
    minHeight: 110,
    textAlignVertical: "top",
    paddingTop: 12,
  },

  estimateText: {
    color: C.primary,
    fontWeight: "800",
    fontSize: 13,
    marginBottom: 6,
    marginTop: -4,
  },

  addonWrap: { marginBottom: 8 },
  addonToggle: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  addonCheck: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
  },
  addonCheckActive: { backgroundColor: C.primary, borderColor: C.primary },
  addonLabel: { fontWeight: "700", color: C.muted, fontSize: 14 },
  addonLabelActive: { color: C.text },
  addonInput: {
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: C.text,
    marginTop: 6,
  },

  totalBox: {
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
      android: { elevation: 2 },
    }),
  },
  totalLineRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  totalLineLabel: { color: C.muted, fontWeight: "700", fontSize: 13 },
  totalLineValue: { color: C.text, fontWeight: "700", fontSize: 13 },
  totalSumRow: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    marginTop: 6,
    paddingTop: 8,
    marginBottom: 0,
  },
  totalSumLabel: { fontWeight: "900", color: C.text, fontSize: 15 },
  totalSumValue: { fontWeight: "900", color: C.primary, fontSize: 16 },

  /* delivery */
  deliveryInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  deliveryInput: { flex: 1, fontSize: 14, color: C.text },
  suggestStateRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  suggestStateText: { color: C.muted, fontWeight: "700", fontSize: 13 },
  errorText: { color: "#EF4444", fontWeight: "700", fontSize: 13, marginBottom: 8 },
  fieldError: { color: "#DC2626", fontSize: 12, fontWeight: "700", marginTop: 4, marginBottom: 4 },
  inputError: { borderColor: "#DC2626" },
  suggestionsList: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    overflow: "hidden",
    marginBottom: 10,
  },
  suggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  suggestionRowLast: { borderBottomWidth: 0 },
  suggestionTitle: { fontWeight: "700", color: C.text, fontSize: 14 },
  suggestionSub: { fontWeight: "600", color: C.muted, fontSize: 12, marginTop: 2 },
  deliveryActions: { marginBottom: 8 },
  deliveryMapBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: C.primary,
    borderWidth: 1,
    borderColor: C.primary,
  },
  deliveryMapBtnText: { fontWeight: "800", color: "#fff", fontSize: 13 },

  /* bottom */
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: C.bg,
    borderTopWidth: 0,
  },
  submitBtn: {
    backgroundColor: C.primary,
    borderRadius: 20,
    paddingVertical: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...Platform.select({
      ios: { shadowColor: "#0A84FF", shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
      android: { elevation: 4 },
    }),
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitTxt: { color: "#fff", fontWeight: "900", fontSize: 16 },
});
