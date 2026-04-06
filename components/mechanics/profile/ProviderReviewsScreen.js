// components/mechanics/profile/ProviderReviewsScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, RefreshControl } from "react-native";
import { useRoute } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { supabase } from "../../../supabase";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";
import { getCachedCategoryLabel, resolveCanonicalCategoryFields } from "../../../services/categories";
import { getProviderReviewFeed, listenProviderReviews } from "../../../services/providersService";
import ScreenLoader from "../../shared/ScreenLoader";

function Stars({ rating = 0 }) {
  const r = Math.max(0, Math.min(5, Number(rating) || 0));
  const full = Math.floor(r);
  const half = r - full >= 0.5;
  return (
    <Text style={styles.starText16}>
      {"★".repeat(full)}
      {half ? "½" : ""}
      {full === 0 && !half ? "—" : ""} {r ? `(${r.toFixed(1)})` : ""}
    </Text>
  );
}

function normalizeText(r) {
  return r?.comment || r?.text || r?.review || r?.message || "";
}

function pickTitle(r) {
  const categoryFields = resolveCanonicalCategoryFields({
    category_key: r?.category_key ?? r?.categoryKey,
    service_type: r?.service_type ?? r?.serviceType,
  });
  const categoryLabel = categoryFields.categoryKey
    ? getCachedCategoryLabel(categoryFields.categoryKey)
    : null;

  return (
    r?.service_name ||
    r?.serviceName ||
    r?.job_title ||
    r?.title ||
    categoryLabel ||
    r?.category_key ||
    r?.service_type ||
    null
  );
}

export default function ProviderReviewsScreen() {
  const route = useRoute();
  const requestedProviderId = route?.params?.providerId || null;
  const providerName = route?.params?.providerName || "mekanikeren";
  const isPublicView = Boolean(requestedProviderId);

  const [uid, setUid] = useState(requestedProviderId);
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState({ avgRating: 0, reviewCount: 0 });
  const [error, setError] = useState(null);

  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all"); // all | 5 | 4 | 3 | 2 | 1

  useEffect(() => {
    if (requestedProviderId) {
      setUid(requestedProviderId);
      return undefined;
    }

    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!alive) return;
        setUid(data?.user?.id ?? null);
      } catch {
        if (!alive) return;
        setUid(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [requestedProviderId]);

  useEffect(() => {
    if (!uid) {
      setLoading(false);
      setReviews([]);
      setSummary({ avgRating: 0, reviewCount: 0 });
      return;
    }
    setLoading(true);
    setError(null);

    const unsub = listenProviderReviews(
      uid,
      (payload) => {
        setReviews(Array.isArray(payload?.reviews) ? payload.reviews : []);
        setSummary({
          avgRating: Number(payload?.avgRating) || 0,
          reviewCount: Number(payload?.reviewCount) || 0,
        });
        setLoading(false);
      },
      (e) => {
        setError(e?.message || String(e));
        setLoading(false);
      },
      { limit: 500 }
    );

    return () => unsub?.();
  }, [uid]);

  const filtered = useMemo(() => {
    const arr = [...(reviews || [])].sort(
      (a, b) => (new Date(b?.created_at || 0).getTime() || 0) - (new Date(a?.created_at || 0).getTime() || 0)
    );
    if (filter === "all") return arr;
    const target = Number(filter);
    return arr.filter((r) => Math.round(Number(r?.rating) || 0) === target);
  }, [reviews, filter]);

  const onRefresh = useCallback(async () => {
    if (!uid) return;

    setRefreshing(true);
    try {
      const payload = await getProviderReviewFeed(uid, { limit: 500 });
      setReviews(Array.isArray(payload?.reviews) ? payload.reviews : []);
      setSummary({
        avgRating: Number(payload?.avgRating) || 0,
        reviewCount: Number(payload?.reviewCount) || 0,
      });
      setError(null);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setRefreshing(false);
    }
  }, [uid]);

  const chips = [
    { key: "all", label: "Alle" },
    { key: "5", label: "5" },
    { key: "4", label: "4" },
    { key: "3", label: "3" },
    { key: "2", label: "2" },
    { key: "1", label: "1" },
  ];

  if (loading) {
    return <ScreenLoader message="Henter anmeldelser…" />;
  }

  if (error) {
    return (
      <View style={styles.loader}>
        <Text style={styles.loaderText}>Fejl: {error}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, styles.contentRaised]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Anmeldelser</Text>
        <Text style={styles.pageSubtitle}>
          {isPublicView
            ? `Se hvad bådejere siger om ${providerName}.`
            : "Se dine ratings og feedback fra bådejere."}
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Overblik</Text>
          <Stars rating={summary.avgRating} />
        </View>
        <Text style={styles.cardMeta}>
          {summary.reviewCount} {summary.reviewCount === 1 ? "anmeldelse" : "anmeldelser"}
        </Text>
      </View>

      <View style={styles.chipRow}>
        {chips.map((c) => {
          const active = filter === c.key;
          return (
            <TouchableOpacity
              key={c.key}
              onPress={() => setFilter(c.key)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {c.key === "all" ? c.label : `★ ${c.label}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Ingen anmeldelser endnu</Text>
          <Text style={styles.emptyText}>
            {isPublicView
              ? "Når denne mekaniker får anmeldelser, dukker de op her."
              : "Når bådejere anmelder dine afsluttede opgaver, dukker de op her."}
          </Text>
        </View>
      ) : (
        filtered.map((r, idx) => {
          const rating = Number(r?.rating) || 0;
          const text = normalizeText(r);
          const title = pickTitle(r) || r?.serviceTitle;
          const date = r?.created_at ? new Date(r.created_at).toLocaleDateString("da-DK") : null;

          return (
            <View key={String(r?.id || idx)} style={styles.reviewCard}>
              <View style={styles.reviewTopRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewTitle} numberOfLines={1}>
                    {title || "Anmeldelse"}
                  </Text>
                  <Text style={styles.reviewMeta}>
                    {date ? `${date} · ` : ""}Rating: {rating ? rating.toFixed(1) : "—"}
                  </Text>
                </View>
                <Feather name="star" size={18} color={COLORS.star} />
              </View>

              {text ? <Text style={styles.reviewText}>{text}</Text> : <Text style={styles.reviewTextMuted}>Ingen tekst.</Text>}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
