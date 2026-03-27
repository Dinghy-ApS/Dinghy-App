import { useCallback, useEffect, useState } from "react";

import { supabase } from "../../../../supabase";
import useAddressPicker, {
  TRANSPORT_MECHANIC_COMES,
  TRANSPORT_OWNER_DELIVERS,
} from "./useAddressPicker";
import useBoatSelector from "./useBoatSelector";
import useDeadlinePicker from "./useDeadlinePicker";
import useMediaUpload from "./useMediaUpload";
import useServiceSelector from "./useServiceSelector";

function toFiniteOrNull(value) {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const next = Number(value);
  return Number.isFinite(next) ? next : null;
}

function toPositiveIntOrNull(value) {
  const next = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(next) && next > 0 ? next : null;
}

function normalizeOwnerOnboardingDefaults(raw) {
  const source = raw && typeof raw === "object" ? raw : {};

  const label = String(source.default_location_label || source.home_base_label || "").trim();
  let lat = toFiniteOrNull(source.default_location_lat ?? source.home_base_lat);
  let lng = toFiniteOrNull(source.default_location_lng ?? source.home_base_lng);

  if (lat === 0 && lng === 0 && (!label || label === "0.00000, 0.00000")) {
    lat = null;
    lng = null;
  }

  const location = lat != null && lng != null ? { lat, lng, label } : null;
  const defaultTransportMode =
    String(source.default_transport_mode || "").trim().toLowerCase() === TRANSPORT_OWNER_DELIVERS
      ? TRANSPORT_OWNER_DELIVERS
      : TRANSPORT_MECHANIC_COMES;
  const distanceRaw = toPositiveIntOrNull(
    source.default_delivery_distance_km ?? source.distance_km
  );

  return {
    location,
    transportMode: defaultTransportMode,
    deliveryDistanceKm: distanceRaw ?? 30,
  };
}

export default function useNewRequestForm({ navigation, route }) {
  const [step, setStep] = useState(0);
  const [ownerId, setOwnerId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [requestTitle, setRequestTitle] = useState("");
  const [description, setDescription] = useState("");

  const boat = useBoatSelector(ownerId);
  const service = useServiceSelector(boat.boatId);
  const media = useMediaUpload();
  const address = useAddressPicker({ navigation, route });
  const deadline = useDeadlinePicker();
  const applyInitialAddressDefaults = address.applyInitialDefaults;
  const resetAddress = address.resetToDefaults;
  const resetDeadline = deadline.resetToDefaults;
  const clearMedia = media.clearMedia;
  const resetServiceSelector = service.resetServiceSelector;

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;

        const uid = userData?.user?.id ?? null;
        if (!alive) return;

        setOwnerId(uid);

        const ownerDefaultsRow = uid
          ? await supabase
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
          : null;

        if (!alive) return;

        const defaults = normalizeOwnerOnboardingDefaults({
          ...(userData?.user?.user_metadata?.owner_onboarding || {}),
          ...(ownerDefaultsRow || {}),
        });

        applyInitialAddressDefaults(defaults);
      } catch (err) {
        console.error("Init fejl:", err);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [applyInitialAddressDefaults]);

  const resetForm = useCallback(() => {
    setStep(0);
    setRequestTitle("");
    setDescription("");
    resetServiceSelector();
    clearMedia();
    resetAddress();
    resetDeadline();
  }, [clearMedia, resetAddress, resetDeadline, resetServiceSelector]);

  return {
    step,
    setStep,
    ownerId,
    loading,
    requestTitle,
    setRequestTitle,
    description,
    setDescription,
    boat,
    service,
    media,
    address,
    deadline,
    resetForm,
  };
}
