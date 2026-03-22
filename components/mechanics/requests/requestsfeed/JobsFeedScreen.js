// components/mechanics/requests/requestsfeed/JobsFeedScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  RefreshControl,
  Animated,
  Easing,
  Platform,
} from "react-native";
import DinghyAlert from "../../../../services/DinghyAlert";
import MapView, { Circle, Marker } from "react-native-maps";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { supabase } from "../../../../supabase";

import styles from "../../../../styles/mechanics/requests/requestsfeed/jobsFeedStyles";
import JobCard from "../JobCard";
import JobsSearchModal from "./JobsSearchModal";
import RequestImage from "../../../shared/requests/RequestImage";

import {
  DKK,
  getCurrentUserId,
  getServiceCatalogMap,
  isDeadlineExpired,
  listOpenJobs,
  normalizeServiceRequest,
  shortLocationLabel,
  moneyOrNull,
} from "../../../../services/requestsService";
// moneyOrNull bruges til accepted_price check

import { getProviderProfile } from "../../../../services/providersService";
import { connectCreateAccount, connectGetAccountLink, connectGetAccountStatus } from "../../../../services/stripeConnectService";
import * as WebBrowser from "expo-web-browser";
import ScreenLoader from "../../../shared/ScreenLoader";

/** Kategori labels (root id -> label) */
const ROOT_LABELS = {
  engine: "Motor",
  hull: "Skrog",
  electrical: "El",
  rigging: "Rig & sejl",
  winter: "Vinteropbevaring",
  plumbing: "Vand & gas",
  nav: "Elektronik",
  cleaning: "Rengøring & klargøring",
  misc: "Diverse",
};

function rootIdFromServiceType(serviceType) {
  const s = String(serviceType || "");
  if (!s) return "misc";
  const root = s.split(".")[0];
  return root || "misc";
}

function formatYmd(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseYmd(value) {
  const s = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const DEFAULT_FILTERS = {
  where: "",
  flexOnly: false,
  deadlineYmd: "",
  rootIds: [],
};

function applyAllFilters({ items, provider, filters }) {
  const q = String(filters?.where || "").trim().toLowerCase();
  const dateFilter = parseYmd(filters?.deadlineYmd);

  const providerLat = Number(provider?.geo?.lat);
  const providerLng = Number(provider?.geo?.lng);
  const providerKm = Number(provider?.km);

  const hasRadius =
    Number.isFinite(providerLat) &&
    Number.isFinite(providerLng) &&
    Number.isFinite(providerKm) &&
    providerKm >= 0; // ✅ 0 km betyder "0 km radius"


  const providerServices =
    Array.isArray(provider?.services) && provider.services.length > 0
      ? new Set(provider.services.map(String))
      : null;

  const rootSet =
    Array.isArray(filters?.rootIds) && filters.rootIds.length > 0
      ? new Set(filters.rootIds)
      : null;

  return (items || []).filter((j) => {
    if (isDeadlineExpired(j)) return false;

    // ✅ mere robust service-type match (hvis schema varierer)
    const serviceKey =
      j?.service_type ??
      j?.serviceType ??
      j?.service_id ??
      j?.serviceId ??
      j?.service ??
      null;

    if (providerServices && serviceKey != null) {
      if (!providerServices.has(String(serviceKey))) return false;
    }

    if (rootSet) {
      if (!rootSet.has(j.rootId || "misc")) return false;
    }

    if (hasRadius) {
      const loc = j.locationParsed;
      if (!loc) return false;
      const dist = haversineKm(
        providerLat,
        providerLng,
        Number(loc.lat),
        Number(loc.lng)
      );
      if (!Number.isFinite(dist) || dist > providerKm) return false;
    }

    if (filters?.flexOnly) {
      const isFlex =
        String(j?.deadline_type || "").toLowerCase().includes("fleks") ||
        String(j?.deadlineLabel || "").toLowerCase().includes("fleks") ||
        String(j?.deadline_type || "").toLowerCase() === "flexible";
      if (!isFlex) return false;
    }

    if (dateFilter) {
      const at = j?.deadline_at ? new Date(j.deadline_at) : null;
      if (!at || Number.isNaN(at.getTime())) return false;
      if (formatYmd(at) !== formatYmd(dateFilter)) return false;
    }

    if (q) {
      const place = j?.locationParsed?.label ? shortLocationLabel(j.locationParsed.label) : "";
      const hay = [
        place,
        j?.locationParsed?.label,
        j?.service_name,
        j?.title,
        j?.deadlineLabel,
        ROOT_LABELS[j.rootId] || j.rootId,
        j?.boat?.name,
        j?.boat?.model,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

export default function JobsFeedScreen({ navigation }) {
  const width = Dimensions.get("window").width;
  const pagerRef = useRef(null);
  const mapRef = useRef(null);
  const lastMarkerPressTsRef = useRef(0);
  const bannerAnim = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();

  const [uid, setUid] = useState(null);
  const [tab, setTab] = useState("list"); // "list" | "map"

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [jobs, setJobs] = useState([]);
  const [catalogMap, setCatalogMap] = useState({});

  const [provider, setProvider] = useState({
    km: null,
    geo: null,
    services: null,
    chargesEnabled: null,
  });
  const [stripeLoading, setStripeLoading] = useState(false);

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedMapJobId, setSelectedMapJobId] = useState(null);

  // realtime debounce
  const rtTimerRef = useRef(null);
  const providerTimerRef = useRef(null);

  const refreshOpenJobs = useCallback(
    async ({ silent = true } = {}) => {
      try {
        const rows = await listOpenJobs();
        const cleaned = uid ? (rows || []).filter((r) => String(r.owner_id) !== String(uid)) : rows;
        setJobs(Array.isArray(cleaned) ? cleaned : []);
      } catch (e) {
        if (!silent) DinghyAlert.show("Fejl", e?.message || "Kunne ikke hente opgaver.", { type: "danger" });
        setJobs([]);
      }
    },
    [uid]
  );

  const refreshProviderProfile = useCallback(async (id) => {
    if (!id) {
      setProvider({ km: null, geo: null, services: null });
      return;
    }

    try {
      const p = await getProviderProfile(id);

      const kmRaw =
        p?.willing_to_travel_km ??
        p?.willingToTravelKm ??
        p?.willing_to_travel ??
        null;

      const km = Number.isFinite(Number(kmRaw)) ? Number(kmRaw) : null;

      const geo =
        p?.geo && typeof p.geo === "object" && p.geo.lat != null && p.geo.lng != null
          ? p.geo
          : null;

      const services = Array.isArray(p?.services) ? p.services.map(String) : null;

      const chargesEnabled = p?.charges_enabled ?? p?.chargesEnabled ?? null;

      setProvider((prev) => ({
        km: km ?? prev?.km ?? null,
        geo: geo ?? prev?.geo ?? null,
        services: services ?? prev?.services ?? null,
        chargesEnabled: chargesEnabled ?? prev?.chargesEnabled ?? null,
      }));
    } catch {
      // behold sidste kendte provider-data ved midlertidige fetch-fejl
    }
  }, []);

  const scheduleRealtimeRefresh = useCallback(() => {
    if (rtTimerRef.current) clearTimeout(rtTimerRef.current);
    rtTimerRef.current = setTimeout(() => {
      refreshOpenJobs({ silent: true });
    }, 350);
  }, [refreshOpenJobs]);

  const scheduleProviderRefresh = useCallback(
    (id) => {
      if (providerTimerRef.current) clearTimeout(providerTimerRef.current);
      providerTimerRef.current = setTimeout(() => {
        refreshProviderProfile(id);
      }, 250);
    },
    [refreshProviderProfile]
  );

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);

    try {
      const id = await getCurrentUserId();
      setUid(id);

      const map = await getServiceCatalogMap();
      setCatalogMap(map || {});

      await refreshProviderProfile(id);
      await refreshOpenJobs({ silent: true });
    } catch (e) {
      console.warn("JobsFeed load error:", e?.message);
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke hente opgaver.", { type: "danger" });
      setJobs([]);
      setProvider({ km: null, geo: null, services: null });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [refreshOpenJobs, refreshProviderProfile]);

  useEffect(() => {
    load();
    return () => {
      if (rtTimerRef.current) clearTimeout(rtTimerRef.current);
      if (providerTimerRef.current) clearTimeout(providerTimerRef.current);
    };
  }, [load]);

  // ✅ FOCUS: refresh jobs + provider (så filters slår igennem med det samme)
  useFocusEffect(
    useCallback(() => {
      let alive = true;

      (async () => {
        const id = uid || (await getCurrentUserId().catch(() => null));
        if (!alive) return;
        if (id && !uid) setUid(id);

        // refresh provider først (så filtering matcher)
        await refreshProviderProfile(id);
        await refreshOpenJobs({ silent: true });
      })();

      const jobsChannel = supabase
        .channel(`sr_open_feed_live_${uid || "anon"}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "service_requests" }, () => {
          if (!alive) return;
          scheduleRealtimeRefresh();
        })
        .subscribe();

      // ✅ lyt på providers ændringer (services/geo/km) og refresh provider
      const providersChannel =
        uid
          ? supabase
              .channel(`providers_live_${uid}`)
              .on(
                "postgres_changes",
                { event: "*", schema: "public", table: "providers", filter: `profile_id=eq.${uid}` },
                () => {
                  if (!alive) return;
                  scheduleProviderRefresh(uid);
                }
              )
              .subscribe()
          : null;

      return () => {
        alive = false;
        if (rtTimerRef.current) clearTimeout(rtTimerRef.current);
        if (providerTimerRef.current) clearTimeout(providerTimerRef.current);
        supabase.removeChannel(jobsChannel);
        if (providersChannel) supabase.removeChannel(providersChannel);
      };
    }, [uid, refreshOpenJobs, refreshProviderProfile, scheduleRealtimeRefresh, scheduleProviderRefresh])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshProviderProfile(uid);
      await refreshOpenJobs({ silent: true });
    } finally {
      setRefreshing(false);
    }
  }, [refreshOpenJobs, refreshProviderProfile, uid]);

  const handleStripeConnect = useCallback(async () => {
    if (stripeLoading) return;
    setStripeLoading(true);
    try {
      await connectCreateAccount();
      const { url } = await connectGetAccountLink({
        return_url: "https://www.dinghy.dk/",
        refresh_url: "https://www.dinghy.dk/",
      });
      if (!url) throw new Error("Manglede onboarding URL.");
      await WebBrowser.openBrowserAsync(url);

      // Sync Stripe status after returning
      try {
        const status = await connectGetAccountStatus();
        const enabled = status?.charges_enabled ?? false;
        setProvider((prev) => ({ ...prev, chargesEnabled: enabled }));
        if (uid) await refreshProviderProfile(uid);
      } catch {
        if (uid) await refreshProviderProfile(uid);
      }
    } catch (e) {
      DinghyAlert.show("Stripe", e?.message || "Kunne ikke starte Stripe-opsætning.", { type: "danger" });
    } finally {
      setStripeLoading(false);
    }
  }, [stripeLoading, uid, refreshProviderProfile]);

  const goTab = useCallback(
    (nextTab) => {
      setTab(nextTab);
      const x = nextTab === "map" ? width : 0;
      pagerRef.current?.scrollTo({ x, y: 0, animated: true });
    },
    [width]
  );

  const onSwipeEnd = useCallback(
    (e) => {
      const x = e?.nativeEvent?.contentOffset?.x ?? 0;
      const page = Math.round(x / width);
      setTab(page === 1 ? "map" : "list");
    },
    [width]
  );

  const items = useMemo(() => {
    return (jobs || [])
      .map((sr) => normalizeServiceRequest(sr, catalogMap))
      .filter(Boolean)
      .map((j) => {
        const loc = j.locationParsed;
        const place = loc?.label ? shortLocationLabel(loc.label) : "";
        const ownerDeliversBoat = Boolean(j?.owner_delivers_boat ?? j?.ownerDeliversBoat);
        const ownerDeliveryDistanceKm = Number(j?.owner_delivery_distance_km ?? j?.ownerDeliveryDistanceKm);

        const infoRows = [];
        if (place) infoRows.push({ key: "place", icon: "location-outline", label: place });
        if (j.deadlineLabel) infoRows.push({ key: "deadline", icon: "calendar-outline", label: j.deadlineLabel });
        const transportLabel = ownerDeliversBoat
          ? "Bådejer afleverer"
          : "Mekaniker kommer";
        const transportHint =
          ownerDeliversBoat && Number.isFinite(ownerDeliveryDistanceKm) && ownerDeliveryDistanceKm > 0
            ? `Aflevering op til ${Math.round(ownerDeliveryDistanceKm)} km`
            : ownerDeliversBoat
            ? "Aflevering efter aftale"
            : "Arbejde ved bådens lokation";

        const accepted = moneyOrNull(j.accepted_price);
        const priceLabel = accepted !== null ? DKK(accepted) : null;

        const serviceKey =
          j?.service_type ?? j?.serviceType ?? j?.service_id ?? j?.serviceId ?? null;

        return {
          ...j,
          service_type: serviceKey ?? j.service_type, // keep consistent
          priceLabel,
          meta: infoRows.map((x) => x.label).filter(Boolean).join(" • "),
          infoRows,
          transportLabel,
          transportHint,
          transportMode: ownerDeliversBoat ? "owner_delivers" : "mechanic_comes",
          desc: j.description || "",
          rootId: rootIdFromServiceType(serviceKey ?? j.service_type),
        };
      });
  }, [jobs, catalogMap]);

  const suggestedPlaces = useMemo(() => {
    const counts = new Map();
    for (const j of items) {
      const label = j?.locationParsed?.label ? shortLocationLabel(j.locationParsed.label) : "";
      if (!label) continue;
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label]) => label);
  }, [items]);

  const filtered = useMemo(() => {
    return applyAllFilters({ items, provider, filters });
  }, [items, provider, filters]);

  const groups = useMemo(() => {
    const map = new Map();
    for (const j of filtered) {
      const rootId = j.rootId || "misc";
      if (!map.has(rootId)) map.set(rootId, []);
      map.get(rootId).push(j);
    }

    const arr = Array.from(map.entries()).map(([rootId, jobsInGroup]) => ({
      key: rootId,
      title: ROOT_LABELS[rootId] || "Andre",
      rootId,
      jobs: jobsInGroup.slice(0, 20),
    }));

    arr.sort((a, b) => a.title.localeCompare(b.title, "da"));
    return arr;
  }, [filtered]);

  const initialRegion = useMemo(() => {
    if (provider?.geo?.lat && provider?.geo?.lng) {
      return {
        latitude: Number(provider.geo.lat),
        longitude: Number(provider.geo.lng),
        latitudeDelta: 0.18,
        longitudeDelta: 0.18,
      };
    }

    const first = filtered.find((x) => x.locationParsed);
    if (first?.locationParsed) {
      return {
        latitude: first.locationParsed.lat,
        longitude: first.locationParsed.lng,
        latitudeDelta: 0.18,
        longitudeDelta: 0.18,
      };
    }

    return {
      latitude: 55.6761,
      longitude: 12.5683,
      latitudeDelta: 0.25,
      longitudeDelta: 0.25,
    };
  }, [filtered, provider]);

  const providerGeoPoint = useMemo(() => {
    const lat = Number(provider?.geo?.lat);
    const lng = Number(provider?.geo?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { latitude: lat, longitude: lng };
  }, [provider?.geo?.lat, provider?.geo?.lng]);

  const providerRadiusMeters = useMemo(() => {
    const km = Number(provider?.km);
    if (!Number.isFinite(km) || km <= 0) return null;
    return km * 1000;
  }, [provider?.km]);

  const mapJobs = useMemo(() => {
    return filtered.filter((x) => x.locationParsed);
  }, [filtered]);

  const selectedMapJob = useMemo(() => {
    if (!selectedMapJobId) return null;
    return mapJobs.find((j) => String(j.id) === String(selectedMapJobId)) || null;
  }, [mapJobs, selectedMapJobId]);

  const selectedMapJobImage = useMemo(() => {
    if (!selectedMapJob) return null;
    const imageValue = selectedMapJob?.image_url ?? selectedMapJob?.imageUrl ?? null;
    if (imageValue) return imageValue;

    const mediaList = Array.isArray(selectedMapJob?.media) ? selectedMapJob.media : [];
    const firstImage = mediaList.find(
      (m) => m?.path && String(m?.type || "image").toLowerCase() === "image"
    );
    return firstImage?.path || null;
  }, [selectedMapJob]);

  useEffect(() => {
    if (!selectedMapJobId) return;
    const exists = mapJobs.some((j) => String(j.id) === String(selectedMapJobId));
    if (!exists) setSelectedMapJobId(null);
  }, [mapJobs, selectedMapJobId]);

  useEffect(() => {
    if (tab !== "map") return;
    const coords = [];
    for (const item of mapJobs) {
      const lat = Number(item?.locationParsed?.lat);
      const lng = Number(item?.locationParsed?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      coords.push({ latitude: lat, longitude: lng });
    }
    if (providerGeoPoint) coords.push(providerGeoPoint);
    if (coords.length < 2) return;

    const t = setTimeout(() => {
      try {
        mapRef.current?.fitToCoordinates(coords, {
          edgePadding: { top: 110, right: 56, bottom: 220, left: 56 },
          animated: true,
        });
      } catch {}
    }, 140);

    return () => clearTimeout(t);
  }, [tab, mapJobs, providerGeoPoint]);

  useEffect(() => {
    if (!selectedMapJob) return;
    bannerAnim.setValue(0);
    Animated.timing(bannerAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [selectedMapJob, bannerAnim]);

  const openDetails = useCallback(
    (jobId) => navigation.navigate("JobDetail", { jobId, viewAs: "provider" }),
    [navigation]
  );

  const openFilters = useCallback(() => {
    navigation.navigate("ProviderFilters");
  }, [navigation]);

  const mapBannerBottom = useMemo(() => {
    return Math.max(16, Number(insets?.bottom || 0) + 40);
  }, [insets?.bottom]);

  const hasRadiusConfigured =
    Number.isFinite(Number(provider?.geo?.lat)) &&
    Number.isFinite(Number(provider?.geo?.lng)) &&
    Number.isFinite(Number(provider?.km)) &&
    Number(provider?.km) >= 0;

  const hasServicePreferences =
    Array.isArray(provider?.services) && provider.services.length > 0;

  const feedTip = useMemo(() => {
    if (hasRadiusConfigured && hasServicePreferences) return "";

    if (!hasRadiusConfigured && !hasServicePreferences) {
      return "Tip: Du ser alle opgaver. Vælg radius for at se opgaver tæt på dig, og vælg serviceydelser så feedet matcher det, du kan udføre.";
    }

    if (!hasRadiusConfigured) {
      return "Tip: Vælg radius for at se opgaver tæt på dig.";
    }

    return "Tip: Vælg serviceydelser så feedet matcher de opgaver, du kan udføre.";
  }, [hasRadiusConfigured, hasServicePreferences]);

  const searchSummary = useMemo(() => {
    const where = filters.where?.trim() ? filters.where.trim() : "Hvor som helst";
    const when = filters.flexOnly
      ? "Fleksibel"
      : filters.deadlineYmd?.trim()
      ? filters.deadlineYmd.trim()
      : "Når som helst";
    const types =
      Array.isArray(filters.rootIds) && filters.rootIds.length > 0
        ? `${filters.rootIds.length} typer`
        : "Alle opgaver";

    return `${where} • ${when} • ${types}`;
  }, [filters]);

  if (loading) {
    return <ScreenLoader message="Henter opgaver…" />;
  }

  const showStripeBanner = provider?.chargesEnabled === false;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        {/* Stripe Connect banner — shown when charges_enabled is false */}
        {showStripeBanner && (
          <View style={{
            marginHorizontal: 14,
            marginTop: 14,
            marginBottom: 6,
            backgroundColor: "#FFFFFF",
            borderRadius: 20,
            borderWidth: 1,
            borderColor: "#D7E9FF",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            ...Platform.select({
              ios: {
                shadowColor: "#0A84FF",
                shadowOpacity: 0.10,
                shadowRadius: 16,
                shadowOffset: { width: 0, height: 6 },
              },
              android: { elevation: 3 },
            }),
          }}>
            {/* Ikon */}
            <View style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              backgroundColor: "#EEF6FF",
              borderWidth: 1,
              borderColor: "#D7E9FF",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}>
              <Ionicons name="card-outline" size={22} color="#0A84FF" />
            </View>

            {/* Tekst */}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{
                fontSize: 13,
                fontWeight: "900",
                color: "#111827",
                lineHeight: 18,
              }}>
                Tilknyt din bankkonto
              </Text>
              <Text style={{
                fontSize: 12,
                fontWeight: "700",
                color: "#6B7280",
                marginTop: 2,
                lineHeight: 16,
              }}>
                Påkrævet for at modtage opgaver
              </Text>
            </View>

            {/* Knap */}
            <TouchableOpacity
              onPress={() => navigation.navigate("StripeOnboardingPrep")}
              activeOpacity={0.85}
              style={{
                backgroundColor: "#0A84FF",
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 9,
                flexShrink: 0,
                minWidth: 72,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#fff", fontWeight: "900", fontSize: 13 }}>Tilknyt</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.topRow}>
            <View style={styles.topRowLeft}>
              <TouchableOpacity style={styles.filterBtn} onPress={openFilters} activeOpacity={0.85}>
                <Ionicons name="options-outline" size={18} color="#0A84FF" />
                <Text style={styles.filterBtnText}>Filtre</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.headerTitle}>Find opgave</Text>
          </View>

          <TouchableOpacity
            style={styles.searchTrigger}
            activeOpacity={0.9}
            onPress={() => setSearchOpen(true)}
          >
            <View style={styles.searchIconBox}>
              <Ionicons name="search-outline" size={18} color="#0A84FF" />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.searchTriggerTitle}>Søg</Text>
              <Text style={styles.searchTriggerSub} numberOfLines={1}>
                {searchSummary}
              </Text>
            </View>

            <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
          </TouchableOpacity>

          <View style={styles.segment}>
            <TouchableOpacity
              onPress={() => goTab("list")}
              style={[styles.segmentBtn, tab === "list" && styles.segmentBtnActive]}
              activeOpacity={0.85}
            >
              <Ionicons
                name="list-outline"
                size={16}
                color={tab === "list" ? "#0A84FF" : "#6B7280"}
                style={styles.segmentIcon}
              />
              <Text style={[styles.segmentText, tab === "list" && styles.segmentTextActive]}>
                Liste
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => goTab("map")}
              style={[styles.segmentBtn, tab === "map" && styles.segmentBtnActive]}
              activeOpacity={0.85}
            >
              <Ionicons
                name="map-outline"
                size={16}
                color={tab === "map" ? "#0A84FF" : "#6B7280"}
                style={styles.segmentIcon}
              />
              <Text style={[styles.segmentText, tab === "map" && styles.segmentTextActive]}>
                Kort
              </Text>
            </TouchableOpacity>
          </View>

          {!!feedTip && (
            <View style={styles.notice}>
              <Ionicons name="information-circle-outline" size={18} color="#0A84FF" />
              <Text style={styles.noticeText}>{feedTip}</Text>
            </View>
          )}
        </View>

        <ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onSwipeEnd}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ width }}>
            {groups.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Text style={styles.emptyTitle}>Ingen opgaver lige nu</Text>
                <Text style={styles.emptySubtitle}>Prøv at justere søgning/filtre.</Text>
              </View>
            ) : (
              <FlatList
                data={groups}
                keyExtractor={(g) => g.key}
                contentContainerStyle={styles.groupListContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
                renderItem={({ item: group }) => (
                  <View style={styles.groupSection}>
                    <View style={styles.groupHeader}>
                      <Text style={styles.groupTitle}>{group.title}</Text>
                      <Text style={styles.groupCount}>{group.jobs.length} {group.jobs.length === 1 ? "opgave" : "opgaver"}</Text>
                    </View>

                    <FlatList
                      data={group.jobs}
                      keyExtractor={(j) => String(j.id)}
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.hRowContent}
                      snapToAlignment="start"
                      decelerationRate="fast"
                      renderItem={({ item }) => (
                        <JobCard
                          variant="tile"
                          styles={styles}
                          job={item}
                          onPress={() => openDetails(item.id)}
                        />
                      )}
                    />
                  </View>
                )}
              />
            )}
          </View>

          <View style={{ width }}>
            <View style={styles.mapWrap}>
              <View style={styles.mapSurface}>
                <MapView
                  ref={mapRef}
                  style={styles.map}
                  initialRegion={initialRegion}
                  onPress={() => {
                    if (Date.now() - lastMarkerPressTsRef.current < 180) return;
                    setSelectedMapJobId(null);
                  }}
                >
                  {providerGeoPoint ? (
                    <>
                      {providerRadiusMeters ? (
                        <Circle
                          center={providerGeoPoint}
                          radius={providerRadiusMeters}
                          strokeWidth={2}
                          strokeColor="rgba(10,132,255,0.40)"
                          fillColor="rgba(10,132,255,0.10)"
                        />
                      ) : null}

                      <Marker
                        coordinate={providerGeoPoint}
                        pinColor="#0A84FF"
                        zIndex={999}
                        onPress={() => {
                          lastMarkerPressTsRef.current = Date.now();
                          setSelectedMapJobId(null);
                          try {
                            mapRef.current?.animateToRegion(
                              {
                                latitude: providerGeoPoint.latitude,
                                longitude: providerGeoPoint.longitude,
                                latitudeDelta: 0.07,
                                longitudeDelta: 0.07,
                              },
                              260
                            );
                          } catch {}
                        }}
                      />
                    </>
                  ) : null}

                  {mapJobs.map((x) => {
                    const selected = String(selectedMapJobId) === String(x.id);
                    return (
                      <Marker
                        key={String(x.id)}
                        coordinate={{
                          latitude: x.locationParsed.lat,
                          longitude: x.locationParsed.lng,
                        }}
                        pinColor={selected ? "#B91C1C" : "#EF4444"}
                        zIndex={selected ? 30 : 20}
                        onPress={() => {
                          lastMarkerPressTsRef.current = Date.now();
                          if (selected) {
                            openDetails(x.id);
                            return;
                          }

                          setSelectedMapJobId(x.id);
                          try {
                            mapRef.current?.animateToRegion(
                              {
                                latitude: x.locationParsed.lat,
                                longitude: x.locationParsed.lng,
                                latitudeDelta: 0.07,
                                longitudeDelta: 0.07,
                              },
                              260
                            );
                          } catch {}
                        }}
                      />
                    );
                  })}
                </MapView>

                <View style={styles.mapLegendPill}>
                  <View style={styles.legendItem}>
                    <View style={styles.legendDotBlue} />
                    <Text style={styles.legendText}>Din placering</Text>
                  </View>
                  <View style={styles.legendDivider} />
                  <View style={styles.legendItem}>
                    <View style={styles.legendDotRed} />
                    <Text style={styles.legendText}>{mapJobs.length} opgaver</Text>
                  </View>
                </View>

                {selectedMapJob ? (
                  <Animated.View
                    style={[
                      styles.mapJobBannerWrap,
                      { bottom: mapBannerBottom },
                      {
                        opacity: bannerAnim,
                        transform: [
                          {
                            translateY: bannerAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [24, 0],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.95}
                      style={styles.mapJobBanner}
                      onPress={() => openDetails(selectedMapJob.id)}
                    >
                      <View style={styles.mapJobBannerRow}>
                        <View style={styles.mapJobImageWrap}>
                          <RequestImage
                            value={selectedMapJobImage}
                            imageStyle={styles.mapJobImage}
                            placeholderStyle={styles.mapJobImagePlaceholder}
                            placeholderText="Dinghy"
                          />
                        </View>

                        <View style={styles.mapJobBody}>
                          <View style={styles.mapJobBannerTop}>
                            <Text style={styles.mapJobBannerTitle} numberOfLines={1}>
                              {selectedMapJob.title || selectedMapJob.service_name || "Opgave"}
                            </Text>
                          </View>

                          <View style={styles.mapJobBannerMetaRow}>
                            {!!selectedMapJob.locationParsed?.label ? (
                              <View style={styles.mapJobMetaItem}>
                                <Ionicons name="location-outline" size={14} color="#0A84FF" />
                                <Text style={styles.mapJobMetaText} numberOfLines={1}>
                                  {shortLocationLabel(selectedMapJob.locationParsed.label)}
                                </Text>
                              </View>
                            ) : null}

                            {!!selectedMapJob.deadlineLabel ? (
                              <View style={styles.mapJobMetaItem}>
                                <Ionicons name="calendar-outline" size={14} color="#0A84FF" />
                                <Text style={styles.mapJobMetaText} numberOfLines={1}>
                                  {selectedMapJob.deadlineLabel}
                                </Text>
                              </View>
                            ) : null}
                          </View>

                          <View style={styles.mapJobBannerCta}>
                            <Text style={styles.mapJobBannerCtaText}>Se opgave</Text>
                            <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  </Animated.View>
                ) : null}
              </View>

              {filtered.length === 0 && (
                <View style={styles.mapEmptyOverlay}>
                  <Text style={styles.mapEmptyTitle}>Ingen matches</Text>
                  <Text style={styles.mapEmptySub}>Prøv at ændre søgning/filtre.</Text>
                </View>
              )}
            </View>
          </View>
        </ScrollView>

        <JobsSearchModal
          visible={searchOpen}
          value={filters}
          onClose={() => setSearchOpen(false)}
          onApply={(next) => {
            setFilters(next || DEFAULT_FILTERS);
            setSearchOpen(false);
          }}
          onClear={() => setFilters(DEFAULT_FILTERS)}
          suggestedPlaces={suggestedPlaces}
          resultsCountPreview={applyAllFilters({ items, provider, filters }).length}
          rootLabels={ROOT_LABELS}
        />
      </View>
    </SafeAreaView>
  );
}
