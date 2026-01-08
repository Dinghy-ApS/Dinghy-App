// components/mechanics/profile/ProviderProfileScreen.js
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { View, Text, ActivityIndicator, ScrollView, Alert, Image, TouchableOpacity } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "../../../supabase";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";
import MenuRow from "../../shared/profile/MenuRow";
import ToastBanner from "../../shared/profile/ToastBanner";

import { logout } from "../../../services/authService";
import {
  getProviderProfile,
  getProviderPayouts,
  listenProviderReviews,
  listenProviderJobs,
} from "../../../services/providersService";

WebBrowser.maybeCompleteAuthSession();

/* Links (sendes videre til HelpLegal) */
const SUPPORT_URL = "https://www.harborhub.me/";
const PRIVACY_URL = "https://www.harborhub.me/privacy.html";
const TERMS_URL = "https://www.harborhub.me/terms.html";
const SUPPORT_EMAIL = "support@harborhub.me";

/* Helpers */
const DKK = (n) =>
  typeof n === "number" && Number.isFinite(n)
    ? new Intl.NumberFormat("da-DK", { style: "currency", currency: "DKK", maximumFractionDigits: 0 }).format(n)
    : "—";

function normalizePaymentStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["succeeded", "paid", "completed", "captured"].includes(s)) return "succeeded";
  if (["pending", "processing", "requires_action", "requires_capture"].includes(s)) return "pending";
  if (["failed", "canceled", "cancelled", "refunded"].includes(s)) return "failed";
  return s || "unknown";
}

function pickGrossPrice(job) {
  const cands = [job?.accepted_price, job?.acceptedPrice, job?.price, job?.budget];
  for (const v of cands) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function initialsFrom(s = "") {
  const parts = String(s).trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] || "";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] : "";
  return (a + b).toUpperCase() || "—";
}

export default function ProviderProfileScreen({ navigation }) {
  const [uid, setUid] = useState(null);
  const [userEmail, setUserEmail] = useState(null);

  const [loading, setLoading] = useState(true);
  const [prov, setProv] = useState(null);

  const [jobs, setJobs] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [reviews, setReviews] = useState([]);

  const [error, setError] = useState(null);

  const [toast, setToast] = useState({ visible: false, type: "success", message: "" });
  const showToast = (type, message) => setToast({ visible: true, type, message });
  const hideToast = () => setToast((t) => ({ ...t, visible: false }));

  /* uid */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data, error: uErr } = await supabase.auth.getUser();
        if (uErr) throw uErr;
        const u = data?.user || null;
        if (!alive) return;
        setUid(u?.id ?? null);
        setUserEmail(u?.email ?? null);
      } catch {
        if (!alive) return;
        setUid(null);
        setUserEmail(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /* profil + payouts */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!uid) {
        setLoading(false);
        setProv(null);
        setPayouts([]);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const profile = await getProviderProfile(uid).catch(() => ({}));
        if (cancelled) return;
        setProv(profile || {});

        const payoutsData = await getProviderPayouts(uid, { limit: 300 }).catch(() => []);
        if (cancelled) return;

        const normalized = (payoutsData || [])
          .map((p) => ({ ...p, paymentStatus: normalizePaymentStatus(p?.status) }))
          .sort(
            (a, b) =>
              (new Date(b?.created_at || 0).getTime() || 0) - (new Date(a?.created_at || 0).getTime() || 0)
          );

        setPayouts(normalized);
      } catch (e) {
        if (!cancelled) setError(e?.message || String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid]);

  /* live jobs */
  useEffect(() => {
    if (!uid) return;
    const unsub = listenProviderJobs(
      uid,
      (arr) => setJobs(Array.isArray(arr) ? arr : []),
      (e) => setError(e?.message || String(e))
    );
    return () => unsub?.();
  }, [uid]);

  /* live reviews */
  useEffect(() => {
    if (!uid) return;
    const unsub = listenProviderReviews(
      uid,
      (arr) => setReviews(Array.isArray(arr) ? arr : []),
      (e) => console.warn("[reviews]", e?.message || e)
    );
    return () => unsub?.();
  }, [uid]);

  /* KPI’er */
  const { activeCount, completedCount, grossRevenue } = useMemo(() => {
    const act = [];
    const done = [];
    let sumGross = 0;

    for (const j of jobs || []) {
      const s = String(j.status || "").toLowerCase();
      const isDone = ["completed", "done", "closed", "reviewed", "paid"].includes(s);

      if (isDone) {
        done.push(j);
        const p = pickGrossPrice(j);
        if (p != null) sumGross += p;
      } else {
        act.push(j);
      }
    }

    return { activeCount: act.length, completedCount: done.length, grossRevenue: sumGross };
  }, [jobs]);

  const payoutsTotalNet = useMemo(() => {
    return (payouts || [])
      .filter((p) => normalizePaymentStatus(p?.status) === "succeeded")
      .reduce((acc, p) => acc + (Number(p?.netAmountDKK) || 0), 0);
  }, [payouts]);

  const { avgRating, reviewCount } = useMemo(() => {
    const valid = (reviews || []).filter((r) => typeof r?.rating === "number" && !Number.isNaN(r.rating));
    const count = valid.length;
    const avg = count ? Math.round((valid.reduce((s, r) => s + Number(r.rating), 0) / count) * 10) / 10 : 0;
    return { avgRating: avg, reviewCount: count };
  }, [reviews]);

  const mitidVerified = !!(prov?.mitid_verified || prov?.mitidVerified);
  const hasStripe = !!(prov?.stripe_account_id || prov?.stripeAccountId);

  const handleLogout = useCallback(() => {
    Alert.alert("Log ud", "Er du sikker på, at du vil logge ud?", [
      { text: "Annuller", style: "cancel" },
      {
        text: "Log ud",
        style: "destructive",
        onPress: async () => {
          try {
            await logout();
          } catch (e) {
            Alert.alert("Fejl", e?.message || "Kunne ikke logge ud.");
          }
        },
      },
    ]);
  }, []);

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter profil…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.loader}>
        <Text style={styles.loaderText}>Fejl: {error}</Text>
      </View>
    );
  }

  const displayName = prov?.display_name || prov?.company_name || prov?.full_name || userEmail || "Min profil";
  const avatarUrl = prov?.avatar_url || prov?.avatarUrl || null;

  const subtitle =
  reviewCount > 0
    ? `★ ${avgRating ? avgRating.toFixed(1) : "—"}`
    : (userEmail || "—");

  const MitIDBadge = () =>
    mitidVerified ? (
      <View style={styles.badgeGood}>
        <Feather name="shield" size={14} color={COLORS.badgeGoodText} />
        <Text style={styles.badgeGoodText}>MitID verificeret</Text>
      </View>
    ) : (
      <View style={styles.badgeBad}>
        <Feather name="shield-off" size={14} color={COLORS.badgeBadText} />
        <Text style={styles.badgeBadText}>Ikke verificeret</Text>
      </View>
    );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: 28 }]}
    >
      <ToastBanner visible={toast.visible} type={toast.type} message={toast.message} onHide={hideToast} />

      {/* Profilkort (ingen dublet KPI) */}
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.profileCard}
        onPress={() => navigation.navigate("ProviderAccountSettings")}
      >
        <View style={styles.profileLeft}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>{initialsFrom(displayName)}</Text>
            </View>
          )}

          <View style={styles.profileNameWrap}>
            <Text style={styles.profileName} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.profileSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        </View>

        <View style={styles.profileRightBadge}>
          <MitIDBadge />
          <Feather name="chevron-right" size={18} color={COLORS.muted} />
        </View>
      </TouchableOpacity>

      {/* KPI’er (som “bedrifter”) */}
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Feather name="briefcase" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{activeCount}</Text>
          <Text style={styles.kpiLabel}>Aktive jobs</Text>
        </View>

        <View style={styles.kpiCard}>
          <Feather name="check-circle" size={18} color={COLORS.good} />
          <Text style={styles.kpiValue}>{completedCount}</Text>
          <Text style={styles.kpiLabel}>Afsluttede</Text>
        </View>

        <View style={styles.kpiCard}>
          <Feather name="credit-card" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{DKK(grossRevenue)}</Text>
          <Text style={styles.kpiLabel}>Omsætning (aftalt)</Text>
        </View>

        <View style={styles.kpiCard}>
          <Feather name="arrow-down-circle" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{DKK(payoutsTotalNet)}</Text>
          <Text style={styles.kpiLabel}>Udbetalt (netto)</Text>
        </View>
      </View>

      {/* Din hverdag */}
      <Text style={styles.sectionTitle}>Din hverdag</Text>
      <MenuRow
        icon="calendar"
        title="Kalender"
        subtitle="Se dine bookinger og planlægning"
        onPress={() => navigation.navigate("ProviderCalendar")}
      />
      <MenuRow
        icon="arrow-down-circle"
        title="Udbetalinger"
        subtitle={hasStripe ? `Udbetalt i alt: ${DKK(payoutsTotalNet)}` : "Tilføj bankkonto hos Stripe"}
        onPress={() => navigation.navigate("ProviderPayouts")}
        right={hasStripe ? "" : "Kræver"}
      />
      <MenuRow
        icon="shield"
        title="Identitet"
        subtitle={mitidVerified ? "Du er verificeret" : "Bekræft med MitID"}
        onPress={() => navigation.navigate("ProviderIdentity")}
        right={mitidVerified ? "OK" : "Kræver"}
      />

      {/* Historik */}
      <Text style={styles.sectionTitle}>Historik</Text>
      <MenuRow
        icon="check-square"
        title="Færdige jobs"
        subtitle={`Se alle (${completedCount})`}
        onPress={() => navigation.navigate("ProviderCompletedJobs")}
      />
      <MenuRow
        icon="star"
        title="Anmeldelser"
        subtitle={`${reviewCount} ${reviewCount === 1 ? "anmeldelse" : "anmeldelser"}`}
        onPress={() => navigation.navigate("ProviderReviews")}
        right={avgRating ? avgRating.toFixed(1) : "—"}
      />

      {/* Konto */}
      <Text style={styles.sectionTitle}>Konto</Text>
      <MenuRow
        icon="settings"
        title="Kontoinstillinger"
        subtitle="Konto, sletning og sikkerhed"
        onPress={() => navigation.navigate("ProviderAccountSettings")}
      />
      <MenuRow
        icon="help-circle"
        title="Hjælp & juridisk"
        subtitle="Support, privatliv og vilkår"
        onPress={() => navigation.navigate("ProviderHelpLegal", { SUPPORT_URL, PRIVACY_URL, TERMS_URL, SUPPORT_EMAIL })}
      />

      {/* Log ud nederst (ingen support-mail alene her) */}
      <View style={styles.logoutCard}>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutGhost}>
          <Feather name="log-out" size={18} color={COLORS.danger} />
          <Text style={styles.logoutGhostText}>Log ud</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
