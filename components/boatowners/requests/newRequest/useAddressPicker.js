// components/boatowners/requests/newRequest/useAddressPicker.js
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Location from "expo-location";

import { searchAddressSuggestions } from "../../../../services/maps/addressAutocomplete";
import DinghyAlert from "../../../../services/DinghyAlert";
import {
  useDraftStore,
  usePatchNewRequestDraft,
} from "../../../../stores/useDraftStore";

export const TRANSPORT_MECHANIC_COMES = "mechanic_comes";
export const TRANSPORT_OWNER_DELIVERS = "owner_delivers";

const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;

function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toPositiveIntOrNull(v) {
  const n = toFiniteOrNull(v);
  return n != null && n > 0 && Number.isInteger(n) ? n : null;
}

function compactAddressLabel(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const parts = raw.split(",").map((p) => String(p || "").trim()).filter(Boolean);
  if (!parts.length) return raw;
  const first = parts[0] || "";
  const second = parts[1] || "";
  const street =
    /\d/.test(first) ? first : /^\d+[A-Za-z]?$/.test(second) ? `${first} ${second}`.trim() : first;
  let postalCity = "";
  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i];
    if (/\d{4,5}/.test(p)) { postalCity = p; break; }
  }
  if (!postalCity && parts.length >= 2) postalCity = parts[1];
  return [street, postalCity].filter(Boolean).join(", ");
}

/**
 * Manages address/location picking, transport mode, and delivery distance.
 *
 * @param {{ navigation: any, route: any }} param0
 */
export default function useAddressPicker({ navigation, route }) {
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [addressSuggestLoading, setAddressSuggestLoading] = useState(false);
  const [addressSuggestError, setAddressSuggestError] = useState("");
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const picked = useDraftStore((state) => state.newRequest.picked);
  const address = useDraftStore((state) => state.newRequest.address);
  const addressInputFocused = useDraftStore(
    (state) => state.newRequest.addressInputFocused
  );
  const transportMode = useDraftStore(
    (state) => state.newRequest.transportMode
  );
  const deliveryDistanceKm = useDraftStore(
    (state) => state.newRequest.deliveryDistanceKm
  );
  const patchNewRequestDraft = usePatchNewRequestDraft();
  const addressInputRef = useRef(null);
  const suppressAddressSuggestRef = useRef(false);
  const addressSuggestReqRef = useRef(0);
  const defaultsRef = useRef({
    picked: null,
    address: "",
    transportMode: TRANSPORT_MECHANIC_COMES,
    deliveryDistanceKm: 30,
  });

  const setPicked = useCallback(
    (nextValue) => {
      patchNewRequestDraft((draft) => ({
        picked:
          typeof nextValue === "function"
            ? nextValue(draft.picked)
            : nextValue,
      }));
    },
    [patchNewRequestDraft]
  );

  const setAddress = useCallback(
    (nextValue) => {
      patchNewRequestDraft({
        address: String(nextValue || ""),
      });
    },
    [patchNewRequestDraft]
  );

  const setAddressInputFocused = useCallback(
    (nextValue) => {
      patchNewRequestDraft({
        addressInputFocused: !!nextValue,
      });
    },
    [patchNewRequestDraft]
  );

  const setTransportMode = useCallback(
    (nextValue) => {
      patchNewRequestDraft({
        transportMode: String(nextValue || TRANSPORT_MECHANIC_COMES),
      });
    },
    [patchNewRequestDraft]
  );

  const setDeliveryDistanceKm = useCallback(
    (nextValue) => {
      patchNewRequestDraft({
        deliveryDistanceKm: Number(nextValue || 0),
      });
    },
    [patchNewRequestDraft]
  );

  // Apply initial defaults from owner profile (called from the init effect)
  const applyInitialDefaults = useCallback((defaults) => {
    if (defaults.location) {
      suppressAddressSuggestRef.current = true;
      setPicked(defaults.location);
      if (defaults.location.label) {
        setAddress(compactAddressLabel(defaults.location.label) || defaults.location.label);
      }
      setAddressSuggestions([]);
      setAddressSuggestError("");
    }
    setTransportMode(defaults.transportMode);
    setDeliveryDistanceKm(defaults.deliveryDistanceKm);
    defaultsRef.current = {
      picked: defaults.location ? { ...defaults.location } : null,
      address: defaults.location?.label || "",
      transportMode: defaults.transportMode,
      deliveryDistanceKm: defaults.deliveryDistanceKm,
    };
  }, []);

  // Reset to initial defaults (called from resetForm)
  const resetToDefaults = useCallback(() => {
    const d = defaultsRef.current;
    suppressAddressSuggestRef.current = true;
    setPicked(d.picked ? { ...d.picked } : null);
    setAddress(d.address || "");
    setTransportMode(d.transportMode || TRANSPORT_MECHANIC_COMES);
    setDeliveryDistanceKm(d.deliveryDistanceKm || 30);
    setAddressSuggestions([]);
    setAddressSuggestError("");
  }, []);

  // Handle MapPicker return via route params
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

  // Derived
  const pickedDisplayLabel = useMemo(
    () => compactAddressLabel(picked?.label || ""),
    [picked?.label]
  );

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

  const deliveryDistanceValue = useMemo(
    () => toPositiveIntOrNull(deliveryDistanceKm),
    [deliveryDistanceKm]
  );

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

  const onChangeAddress = useCallback((text) => {
    const next = String(text || "");
    setAddress(next);
    setAddressSuggestError("");
    const currentLabel = String(picked?.label || "").trim();
    if (picked && next.trim() !== currentLabel) setPicked(null);
    if (!next.trim()) setAddressSuggestions([]);
  }, [picked]);

  // Debounced address suggestions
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
      } catch {
        if (addressSuggestReqRef.current !== reqId) return;
        setAddressSuggestions([]);
        setAddressSuggestError("Kunne ikke hente adresseforslag lige nu.");
      } finally {
        if (addressSuggestReqRef.current === reqId) setAddressSuggestLoading(false);
      }
    }, ADDRESS_SUGGEST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [address]);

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
      applyAddressSuggestion({ lat: latitude, lng: longitude, label: query });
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

  return {
    picked,
    address,
    setAddress,
    addressInputFocused,
    setAddressInputFocused,
    addressSuggestions,
    addressSuggestLoading,
    addressSuggestError,
    resolvingAddress,
    transportMode,
    setTransportMode,
    deliveryDistanceKm,
    setDeliveryDistanceKm,
    addressInputRef,
    pickedDisplayLabel,
    pickedAddressParts,
    deliveryDistanceValue,
    applyAddressSuggestion,
    onChangeAddress,
    geocodeAddress,
    openMap,
    applyInitialDefaults,
    resetToDefaults,
  };
}
