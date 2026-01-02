// /components/mechanics/JobsFeedScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import MapView, { Marker, Callout } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { supabase } from "../../../../supabase";
import styles from "../../../../styles/mechanics/requests/requestsfeed/jobsFeedStyles";
import { getProviderProfile } from "../../../../services/providersService";

const REQUESTS_BUCKET = "requests";

function isHttpUrl(x) {
  return typeof x === "string" && /^https?:\/\//i.test(x);
}

async function resolveImageUrl(pathOrUrl) {
  if (!pathOrUrl) return null;
  if (isHttpUrl(pathOrUrl)) return pathOrUrl;

  // 1) Prøv signed (virker til private buckets)
  const { data: signed, error: sErr } = await supabase.storage
    .from(REQUESTS_BUCKET)
    .createSignedUrl(pathOrUrl, 60 * 60);

  if (!sErr && signed?.signedUrl) return signed.signedUrl;

  // 2) Fallback public url (hvis bucket er public)
  const { data: pub } = supabase.storage.from(REQUESTS_BUCKET).getPublicUrl(pathOrUrl);
  return pub?.publicUrl ?? null;
}

function RequestImage({ value, style }) {
  const [uri, setUri] = React.useState(null);

  React.useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const u = await resolveImageUrl(value);
        if (alive) setUri(u);
      } catch {
        if (alive) setUri(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, [value]);

  if (!uri) return null;

  return <Image source={{ uri }} style={style} resizeMode="cover" />;
}

/* ---------- Helpers ---------- */
function DKK(n) {
  return Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";
}

function haversineKm(a, b) {
  if (!a || !b) return null;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function formatDistanceKm(km) {
  if (km == null) return "Ukendt afstand";
  if (km < 1) return "< 1 km";
  return `~${Math.round(km)} km`;
}

function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts === "number") return ts;
  if (typeof ts === "string") {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }
  return 0;
}

function safeJson(obj) {
  return obj && typeof obj === "object" ? obj : {};
}

/** Robust geo-udtræk (til providers + requests) */
function pickGeo(obj) {
  const o = safeJson(obj);
  const g =
    o?.base?.geo ||
    o?.geo ||
    o?.location ||
    o?.workLocation ||
    o?.work_location ||
    null;

  if (!g) return null;

  const lat =
    Number.isFinite(g.lat) ? g.lat : Number.isFinite(g.latitude) ? g.latitude : null;
  const lng =
    Number.isFinite(g.lng) ? g.lng : Number.isFinite(g.longitude) ? g.longitude : null;

  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

/** Flatten service catalog -> [{id,name}] */
function flattenLeaves(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const n of nodes) {
    if (!n) continue;
    if (Array.isArray(n.children) && n.children.length) {
      flattenLeaves(n.children, acc);
    } else if (n?.id && n?.name) {
      acc.push({ id: String(n.id), name: String(n.name) });
    }
  }
  return acc;
}

/**
 * Normaliser en service_request row fra Supabase til et “feed-item”.
 * Vi bruger payload til ekstra felter (geo, service_type, budget, deadline, image, boat_id…)
 */
function normalizeRequestRow(r) {
  const payload = safeJson(r?.payload);

  // geo kan ligge i payload.geo / payload.location / payload.address_geo osv.
  const reqGeo =
    pickGeo(payload) ||
    pickGeo(r) ||
    (payload?.address_geo ? pickGeo(payload.address_geo) : null);

  const serviceType =
    payload?.service_type ||
    payload?.serviceType ||
    payload?.service_id ||
    payload?.serviceId ||
    payload?.service ||
    (Array.isArray(payload?.services) ? payload.services[0] : null) ||
    r?.service_type ||
    null;

  const servicesArray =
    Array.isArray(payload?.services) ? payload.services : serviceType ? [serviceType] : [];

  const budget =
    payload?.budget ??
    payload?.price ??
    payload?.expected_price ??
    payload?.expectedPrice ??
    r?.budget ??
    null;

    const image =
    payload?.imageUrl ||
    payload?.image_url ||
    payload?.image ||
    r?.image_url ||    
    r?.imageUrl ||
    r?.image ||
    null;

  const deadline = payload?.deadline ?? r?.deadline ?? null;

  const boatId = payload?.boat_id || payload?.boatId || null;

  return {
    ...r,
    _payload: payload,
    _geo: reqGeo,
    service_type: serviceType ? String(serviceType) : null,
    services: servicesArray.filter(Boolean).map((x) => String(x)),
    budget: Number.isFinite(Number(budget)) ? Number(budget) : null,
    image,
    deadline,
    boat_id: boatId,
  };
}

export default function JobsFeedScreen({ navigation }) {
  const insets = useSafeAreaInsets();

  const [uid, setUid] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [requests, setRequests] = useState([]);
  const [provider, setProvider] = useState(null);

  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState("list"); // "list" | "map"

  // Service id -> name map (fra app_meta)
  const [serviceNameById, setServiceNameById] = useState({});

  // 0) Current user id (Supabase)
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!alive) return;
        setUid(data?.session?.user?.id ?? null);
      } catch (e) {
        console.warn("JobsFeedScreen: kunne ikke hente session:", e?.message);
        if (alive) setUid(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // 1) Hent service-katalog (til visning af navn i stedet for id)
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        // app_meta: key + value(jsonb)
        const { data, error } = await supabase
          .from("app_meta")
          .select("value")
          .eq("key", "service_catalog")
          .maybeSingle();

        if (error) throw error;

        const value = data?.value;
        const catalog = Array.isArray(value?.catalog) ? value.catalog : [];
        const leaves = flattenLeaves(catalog);

        const map = {};
        for (const l of leaves) map[l.id] = l.name;

        if (alive) setServiceNameById(map);
      } catch (e) {
        console.warn("JobsFeedScreen: kunne ikke hente service_catalog:", e?.message);
        if (alive) setServiceNameById({});
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const serviceTitle = useCallback(
    (item) =>
      item?.service_name ||
      (item?.service_type ? serviceNameById[item.service_type] : null) ||
      item?.service_type ||
      item?.title ||
      "Serviceforespørgsel",
    [serviceNameById]
  );

  // 2) Hent provider-profil (for geo/services/radius)
  useEffect(() => {
    let alive = true;

    (async () => {
      if (!uid) {
        setProvider(null);
        return;
      }

      try {
        const p = await getProviderProfile(uid);
        if (alive) setProvider(p || null);
      } catch (e) {
        if (alive) setProvider(null);
        console.warn("JobsFeedScreen: getProviderProfile fejlede:", e?.message);
      }
    })();

    return () => {
      alive = false;
    };
  }, [uid]);

  // 3) Fetch open service_requests + realtime refresh
  const fetchOpenRequests = useCallback(async () => {
    // NOTE:
    // - Hvis I bruger status='open' og provider_id IS NULL som “åben opgave”
    // - Så er det den her query der gælder.
    const { data, error } = await supabase
      .from("service_requests")
      .select("*")
      .eq("status", "open")
      .is("provider_id", null)
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) throw error;

    const normalized = (data || []).map(normalizeRequestRow);
    return normalized;
  }, []);

  const reloadRequests = useCallback(async () => {
    try {
      setError(null);
      const rows = await fetchOpenRequests();
      setRequests(rows);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [fetchOpenRequests]);

  useEffect(() => {
    let alive = true;

    (async () => {
      setLoading(true);
      await reloadRequests();
      if (!alive) return;
    })();

    // Realtime: når noget ændrer sig i service_requests, så hent igen
    const ch = supabase
      .channel("hh_open_requests_feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "service_requests" },
        async () => {
          // “debounce” light: hent igen (simpelt og robust)
          if (!alive) return;
          await reloadRequests();
        }
      )
      .subscribe();

    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [reloadRequests]);

  // Provider-geo + radius + services
  const providerGeo = useMemo(() => {
    // provider.geo gemt fra StartTakingJobs (jsonb), men vi prøver flere feltnavne for robustness
    const pg =
      pickGeo(provider) ||
      pickGeo(provider?._payload) ||
      (provider?.geo ? pickGeo({ geo: provider.geo }) : null);

    return pg;
  }, [provider]);

  const maxKm = useMemo(() => {
    const cand = [
      provider?.willing_to_travel_km,
      provider?.willingToTravelKm,
      provider?.max_distance_km,
      provider?.maxDistanceKm,
      provider?.max_travel_km,
      provider?.maxTravelKm,
    ]
      .map((v) => (typeof v === "number" ? v : Number(v)))
      .find((v) => Number.isFinite(v));
    return cand ?? null;
  }, [provider]);

  const allowedServices = useMemo(() => {
    const arr = Array.isArray(provider?.services) ? provider.services : [];
    return arr.map((s) => String(s).toLowerCase());
  }, [provider?.services]);

  const { items: displayRequests, hiddenByRadius } = useMemo(() => {
    const notOwn = (requests || []).filter((r) => r.owner_id !== uid);

    const withDist = notOwn.map((r) => {
      const reqGeo = r?._geo || pickGeo(r?._payload) || null;
      const distanceKm = providerGeo && reqGeo ? haversineKm(providerGeo, reqGeo) : null;
      return { ...r, distanceKm, _geo: reqGeo };
    });

    // filter by provider services (kompetencer)
    const skillFiltered = withDist.filter((r) => {
      if (!allowedServices || allowedServices.length === 0) return true;

      const reqIds = [];
      if (Array.isArray(r?.services)) r.services.forEach((x) => reqIds.push(String(x)));
      if (r?.service_type) reqIds.push(String(r.service_type));

      if (reqIds.length === 0) return true;

      return reqIds.some((id) => allowedServices.includes(String(id).toLowerCase()));
    });

    // filter by radius
    let hidden = 0;
    const distanceFiltered = skillFiltered.filter((r) => {
      if (!providerGeo || !Number.isFinite(maxKm)) return true;
      if (r.distanceKm == null) return true;
      const keep = r.distanceKm <= maxKm;
      if (!keep) hidden += 1;
      return keep;
    });

    // sort: nearest first, then newest
    distanceFiltered.sort((a, b) => {
      if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
      if (a.distanceKm != null) return -1;
      if (b.distanceKm != null) return 1;
      return toMillis(b.created_at) - toMillis(a.created_at);
    });

    return { items: distanceFiltered, hiddenByRadius: hidden };
  }, [requests, uid, providerGeo, allowedServices, maxKm]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await reloadRequests();
    } finally {
      setRefreshing(false);
    }
  }, [reloadRequests]);

  const openFilters = useCallback(() => {
    navigation.navigate("ProviderFilters");
  }, [navigation]);

  const needsProfile =
    !provider ||
    !Array.isArray(provider.services) ||
    provider.services.length === 0 ||
    !providerGeo;

  /* ---------- Cards (liste) ---------- */
  const renderItem = ({ item }) => {
    // deadline kan ligge i payload som 'flexible' eller en dato-string
    let deadlineText = null;
    if (item.deadline === "flexible") {
      deadlineText = "Fleksibel";
    } else if (typeof item.deadline === "string") {
      const d = new Date(item.deadline);
      deadlineText = Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("da-DK");
    }

    return (
      <View style={styles.card}>
       {!!item.image && <RequestImage value={item.image} style={styles.cardImage} />}

        <Text style={styles.cardTitle}>{serviceTitle(item)}</Text>

        <View style={styles.cardRow}>
          {Number.isFinite(Number(item.budget)) && (
            <Text style={styles.cardPrice}>{DKK(item.budget)}</Text>
          )}
        </View>

        {!!item.description && (
          <Text style={styles.cardDesc} numberOfLines={2}>
            {item.description}
          </Text>
        )}

        {deadlineText ? <Text style={styles.cardMeta}>Deadline: {deadlineText}</Text> : null}
        <Text style={styles.cardMeta}>{formatDistanceKm(item.distanceKm)} væk</Text>

        <TouchableOpacity
          onPress={() => navigation.navigate("JobDetail", { jobId: item.id, viewAs: "provider" })}
          style={styles.btnPrimary}
          activeOpacity={0.85}
        >
          <Text style={styles.btnPrimaryText}>Detaljer</Text>
        </TouchableOpacity>
      </View>
    );
  };

  /* ---------- Kort ---------- */
  const initialRegion = useMemo(() => {
    const dk = {
      latitude: 56.2639,
      longitude: 9.5018,
      latitudeDelta: 5.5,
      longitudeDelta: 5.5,
    };
    if (!providerGeo) return dk;
    return {
      latitude: providerGeo.lat,
      longitude: providerGeo.lng,
      latitudeDelta: 0.6,
      longitudeDelta: 0.6,
    };
  }, [providerGeo]);

  /* ---------- Loading/Error ---------- */
  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter service requests…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.emptyWrap}>
        <Text style={styles.emptyTitle}>Kunne ikke hente forespørgsler</Text>
        <Text style={styles.emptySubtitle}>{error}</Text>
      </View>
    );
  }

  const empty = !displayRequests || displayRequests.length === 0;

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top, 10) }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.topRow}>
          <TouchableOpacity onPress={openFilters} activeOpacity={0.75} style={styles.filterBtn}>
            <Ionicons name="filter-outline" size={18} color="#111827" />
            <Text style={styles.filterBtnText}>Filter</Text>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Find job</Text>

          <View style={styles.topRowSpacer} />
        </View>

        <View style={styles.segment}>
          <TouchableOpacity
            onPress={() => setViewMode("list")}
            style={[styles.segmentBtn, viewMode === "list" && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, viewMode === "list" && styles.segmentTextActive]}>
              Liste
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setViewMode("map")}
            style={[styles.segmentBtn, viewMode === "map" && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, viewMode === "map" && styles.segmentTextActive]}>
              Kort
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {needsProfile && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Du har ikke sat dine filtre op endnu. Tryk “Filter” for at vælge sted, radius og
            opgavetyper.
          </Text>
        </View>
      )}

      {Number(hiddenByRadius) > 0 && (
        <View style={styles.radiusNotice}>
          <Text style={styles.radiusNoticeText}>
            {hiddenByRadius} opgave{hiddenByRadius > 1 ? "r" : ""} skjult pga. din radius.
          </Text>
        </View>
      )}

      {empty ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Ingen passende opgaver</Text>
          <Text style={styles.emptySubtitle}>Prøv at justere dine filtre.</Text>
        </View>
      ) : viewMode === "list" ? (
        <FlatList
          data={displayRequests}
          keyExtractor={(it) => String(it.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
      ) : (
        <View style={styles.mapWrap}>
          <MapView initialRegion={initialRegion} style={styles.map}>
            {providerGeo && (
              <Marker
                coordinate={{ latitude: providerGeo.lat, longitude: providerGeo.lng }}
                title="Din base"
                description="Radius bruges til at filtrere opgaver"
                pinColor="#005079"
              />
            )}

            {displayRequests
              .filter((r) => r._geo)
              .map((r) => (
                <Marker
                  key={r.id}
                  coordinate={{ latitude: r._geo.lat, longitude: r._geo.lng }}
                  title={serviceTitle(r)}
                  description={`${DKK(r.budget)} • ${formatDistanceKm(r.distanceKm)}`}
                >
                  <Callout
                    onPress={() =>
                      navigation.navigate("JobDetail", { jobId: r.id, viewAs: "provider" })
                    }
                  >
                    <View style={{ maxWidth: 240 }}>
                      <Text style={{ fontWeight: "700", marginBottom: 2 }}>{serviceTitle(r)}</Text>

                      {Number.isFinite(Number(r.budget)) ? (
                        <Text style={{ marginBottom: 2 }}>{DKK(r.budget)}</Text>
                      ) : null}

                      <Text style={{ color: "#6B7280", marginBottom: 6 }}>
                        {formatDistanceKm(r.distanceKm)}
                      </Text>

                      <TouchableOpacity
                        onPress={() =>
                          navigation.navigate("JobDetail", { jobId: r.id, viewAs: "provider" })
                        }
                        style={{
                          backgroundColor: "#184E6E",
                          paddingVertical: 8,
                          paddingHorizontal: 12,
                          borderRadius: 8,
                        }}
                      >
                        <Text style={{ color: "white", fontWeight: "600" }}>Se detaljer</Text>
                      </TouchableOpacity>
                    </View>
                  </Callout>
                </Marker>
              ))}
          </MapView>
        </View>
      )}
    </View>
  );
}
