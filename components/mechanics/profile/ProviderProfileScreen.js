import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  ScrollView,
  Image,
  Pressable,
  Platform,
  ActionSheetIOS,
  AppState,
} from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import * as ImagePicker from "expo-image-picker";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";
import MenuRow from "../../shared/profile/MenuRow";
import ToastBanner from "../../shared/profile/ToastBanner";
import ScreenLoader from "../../shared/ScreenLoader";

import {
  getProviderProfile,
  getProviderPayouts,
  listenProviderReviews,
  listenProviderJobs,
} from "../../../services/providersService";

import { uploadAvatar, saveAvatarToUserMetadata } from "../../../services/profile/avatarService";
import { connectGetAccountStatus } from "../../../services/stripeConnectService";

WebBrowser.maybeCompleteAuthSession();

/* Links */
const SUPPORT_URL = "https://www.dinghy.dk/kontakt.html";
const PRIVACY_URL = "https://www.dinghy.dk/privacy.html";
const TERMS_URL = "https://www.dinghy.dk/terms.html";
const LEGAL_URL = "https://www.dinghy.dk/juridisk.html";
const SUPPORT_EMAIL = "support.dinghy@gmail.com";

/* Helpers */
const DKK = (n) =>
  typeof n === "number" && Number.isFinite(n)
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(n)
    : "—";

function normalizePaymentStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["succeeded", "paid", "completed", "captured"].includes(s)) return "succeeded";
  if (["pending", "processing", "requires_action", "requires_capture"].includes(s)) return "pending";
  if (["failed", "canceled", "cancelled", "refunded"].includes(s)) return "failed";
  return s || "unknown";
}


function initialsFrom(s = "") {
  const parts = String(s).trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] || "";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] : "";
  return (a + b).toUpperCase() || "—";
}

function withCacheBust(url, v) {
  if (!url) return null;
  const ver = v || new Date().toISOString();
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(ver)}`;
}

/**
 * ✅ Gem avatar på providers (din tabel bruger PK = profile_id)
 * Kræver: providers.avatar_path, providers.avatar_url, providers.avatar_updated_at
 */
async function persistProviderAvatar({ uid, avatar_path, avatar_url, avatar_updated_at }) {
  if (!uid) throw new Error("Mangler uid.");
  if (!avatar_path) throw new Error("Mangler avatar_path.");

  const now = new Date().toISOString();

  const payload = {
    profile_id: uid,
    avatar_path: avatar_path || null,
    avatar_url: avatar_url || null,
    avatar_updated_at: avatar_updated_at || now,
    updated_at: now,
  };

  const { error } = await supabase.from("providers").upsert(payload, {
    onConflict: "profile_id",
  });

  if (error) throw new Error(error.message);
}

export default function ProviderProfileScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  // ✅ giver luft over tab bar + home-indicator
  const bottomPad = tabBarHeight + insets.bottom + 18;

  const [uid, setUid] = useState(null);
  const [userEmail, setUserEmail] = useState(null);

  const [loading, setLoading] = useState(true);
  const [prov, setProv] = useState(null);

  const [jobs, setJobs] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [reviewSummary, setReviewSummary] = useState(null);

  const [error, setError] = useState(null);

  // Avatar state
  const [photoURL, setPhotoURL] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Toast
  const [toast, setToast] = useState({ visible: false, type: "success", message: "" });
  const showToast = useCallback((type, message) => {
    setToast({ visible: true, type, message });
  }, []);
  const hideToast = useCallback(() => {
    setToast((t) => ({ ...t, visible: false }));
  }, []);

  // Resume tick
  const [resumeTick, setResumeTick] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setResumeTick((x) => x + 1);
    }, [])
  );

  useEffect(() => {
    const ref = { current: AppState.currentState };

    const sub = AppState.addEventListener("change", (next) => {
      const wasBg = ref.current === "background" || ref.current === "inactive";
      const isActive = next === "active";
      ref.current = next;
      if (wasBg && isActive) setResumeTick((x) => x + 1);
    });

    return () => sub?.remove?.();
  }, []);

  /**
   * 🔒 iOS: nested presses kan trigge både avatar + kortet.
   * Vi blokerer derfor "card press" lige efter avatar press.
   */
  const blockCardPressRef = useRef(false);
  const blockCardPress = useCallback(() => {
    blockCardPressRef.current = true;
    setTimeout(() => {
      blockCardPressRef.current = false;
    }, 450);
  }, []);

  /* uid + auth metadata avatar */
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

        const meta = u?.user_metadata || {};
        const metaUrl = meta.avatar_url || null;
        const metaUpdated = meta.avatar_updated_at || null;

        setPhotoURL(metaUrl ? withCacheBust(metaUrl, metaUpdated) : null);
      } catch {
        if (!alive) return;
        setUid(null);
        setUserEmail(null);
        setPhotoURL(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  /* profil + payouts (re-fetch på resume) */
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

        // ✅ Hvis provider-profil har avatar_url, så brug den (owners ser typisk denne)
        if (!uploading) {
          const pUrl = profile?.avatar_url || profile?.avatarUrl || null;
          const pUpdated = profile?.avatar_updated_at || profile?.avatarUpdatedAt || null;

          if (pUrl) {
            setPhotoURL(withCacheBust(pUrl, pUpdated));
          }
        }

        const payoutsData = await getProviderPayouts(uid, { limit: 300 }).catch(() => []);
        if (cancelled) return;

        const normalized = (payoutsData || [])
          .map((p) => ({ ...p, paymentStatus: normalizePaymentStatus(p?.status) }))
          .sort(
            (a, b) =>
              (new Date(b?.created_at || 0).getTime() || 0) -
              (new Date(a?.created_at || 0).getTime() || 0)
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
  }, [uid, resumeTick, uploading]);

  /* auto-sync Stripe status for mekanikere der har stripe_account_id men charges_enabled = false */
  useEffect(() => {
    if (!prov) return;
    const hasStripeId = !!(prov.stripe_account_id || prov.stripeAccountId);
    const alreadyEnabled = !!(prov.charges_enabled ?? prov.chargesEnabled);
    if (!hasStripeId || alreadyEnabled) return;

    connectGetAccountStatus().then((status) => {
      if (status?.charges_enabled) {
        setProv((prev) => prev ? { ...prev, charges_enabled: true, chargesEnabled: true } : prev);
      }
    }).catch(() => {});
  }, [prov?.stripe_account_id, prov?.charges_enabled]);

  /* live jobs */
  useEffect(() => {
    if (!uid) return;

    const unsub = listenProviderJobs(
      uid,
      (arr) => setJobs(Array.isArray(arr) ? arr : []),
      (e) => {
        console.warn("[jobs]", e?.message || e);
        showToast("error", "Live opdatering midlertidigt offline. Prøver igen…");
      }
    );

    return () => unsub?.();
  }, [uid, resumeTick, showToast]);

  /* live reviews */
  useEffect(() => {
    if (!uid) {
      setReviews([]);
      setReviewSummary(null);
      return;
    }

    const unsub = listenProviderReviews(
      uid,
      (payload) => {
        setReviews(Array.isArray(payload?.reviews) ? payload.reviews : []);
        setReviewSummary(
          payload
            ? {
                avgRating: Number(payload?.avgRating) || 0,
                reviewCount: Number(payload?.reviewCount) || 0,
              }
            : null
        );
      },
      (e) => {
        console.warn("[reviews]", e?.message || e);
        showToast("error", "Kunne ikke opdatere anmeldelser live. Prøver igen…");
      }
    );

    return () => unsub?.();
  }, [uid, resumeTick, showToast]);

  /* KPI’er */
  const { activeCount, completedCount } = useMemo(() => {
    const act = [];
    const done = [];

    for (const j of jobs || []) {
      const s = String(j.status || "").toLowerCase();
      const isCancelled = ["cancelled", "canceled", "annulleret", "deleted"].includes(s);
      const isDone = ["completed", "done", "closed", "reviewed", "paid"].includes(s);

      if (isCancelled) continue;
      if (isDone) {
        done.push(j);
      } else {
        act.push(j);
      }
    }

    return { activeCount: act.length, completedCount: done.length };
  }, [jobs]);

  const { payoutsTotalNet, payoutsCount } = useMemo(() => {
    const succeeded = (payouts || []).filter((p) => normalizePaymentStatus(p?.status) === "succeeded");
    return {
      payoutsTotalNet: succeeded.reduce((acc, p) => acc + (Number(p?.netAmountDKK) || 0), 0),
      payoutsCount: succeeded.length,
    };
  }, [payouts]);

  const avgRating = reviewSummary?.avgRating ?? Number(prov?.avgRating ?? 0);
  const reviewCount = reviewSummary?.reviewCount ?? Number(prov?.reviewCount ?? 0);
  const previewReviews = useMemo(
    () => (Array.isArray(reviews) ? reviews.slice(0, 2) : []),
    [reviews]
  );

  const hasStripe = !!(prov?.stripe_account_id || prov?.stripeAccountId);
  const chargesEnabled = !!(prov?.charges_enabled ?? prov?.chargesEnabled);

  // -------- Avatar helpers --------
  async function pickFromLibrary() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      DinghyAlert.show("Tilladelse mangler", "Giv adgang til billeder for at uploade et profilfoto.", { type: "warning" });
      return null;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });

    if (res.canceled) return null;
    return res.assets?.[0]?.uri || null;
  }

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til kameraet.", { type: "warning" });
      return null;
    }

    const res = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });

    if (res.canceled) return null;
    return res.assets?.[0]?.uri || null;
  }

  async function startAvatarUpload(uri) {
    if (!uid) {
      DinghyAlert.show("Ikke logget ind", "Log ind for at ændre profilbillede.", { type: "danger" });
      return;
    }
    if (!uri) return;

    const previous = photoURL;

    // Optimistisk preview (lokal uri)
    setPhotoURL(uri);
    setUploading(true);

    try {
      // ✅ uploadAvatar returnerer { avatar_path, avatar_url }
      const up = await uploadAvatar({ uid, localUri: uri });
      const avatar_path = up?.avatar_path;
      const avatar_url = up?.avatar_url;

      if (!avatar_path || !avatar_url) {
        throw new Error("Upload fejlede: mangler avatar_path/avatar_url.");
      }

      // ✅ fælles cache-buster (også gemt i auth + providers)
      const avatar_updated_at = new Date().toISOString();

      // ✅ Auth metadata (egen profil)
      await saveAvatarToUserMetadata({ avatar_path, avatar_url, avatar_updated_at });

      // ✅ Providers table (owners ser denne)
      await persistProviderAvatar({ uid, avatar_path, avatar_url, avatar_updated_at });

      // Hold local prov state i sync
      setProv((p) => ({
        ...(p || {}),
        avatar_path,
        avatar_url,
        avatar_updated_at,
      }));

      // ✅ UI cache-bust
      setPhotoURL(withCacheBust(avatar_url, avatar_updated_at));
      showToast("success", "Profilbillede opdateret.");
    } catch (e) {
      console.error("Provider avatar upload failed:", e);
      setPhotoURL(previous || null);
      showToast("error", e?.message || "Kunne ikke opdatere profilbilledet.");
    } finally {
      setUploading(false);
    }
  }

  async function handlePickAvatar() {
    if (!uid) {
      DinghyAlert.show("Ikke logget ind", "Log ind for at ændre profilbillede.", { type: "danger" });
      return;
    }
    if (uploading) return;

    const onCamera = async () => {
      const uri = await takePhoto();
      await startAvatarUpload(uri);
    };

    const onLibrary = async () => {
      const uri = await pickFromLibrary();
      await startAvatarUpload(uri);
    };

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ["Tag billede", "Vælg fra arkiv", "Annullér"], cancelButtonIndex: 2 },
        (btn) => {
          if (btn === 0) onCamera();
          else if (btn === 1) onLibrary();
        }
      );
    } else {
      DinghyAlert.custom({
        type: "info",
        title: "Vælg kilde",
        actions: [
          { label: "Tag billede", style: "primary", onPress: onCamera },
          { label: "Vælg fra arkiv", style: "primary", onPress: onLibrary },
          { label: "Annullér", style: "cancel" },
        ],
      });
    }
  }
  // -------------------------------

  if (loading) {
    return <ScreenLoader message="Henter profil…" />;
  }

  if (error) {
    return (
      <View style={styles.loader}>
        <Text style={styles.loaderText}>Fejl: {error}</Text>
      </View>
    );
  }

  const displayName =
    prov?.display_name || prov?.company_name || prov?.full_name || userEmail || "Min profil";

  const subtitle =
    reviewCount > 0 ? `★ ${avgRating ? avgRating.toFixed(1) : "—"}` : userEmail || "—";

  const onOpenAccountSettings = () => {
    if (blockCardPressRef.current) return;
    if (uploading) return;
    navigation.navigate("ProviderAccountSettings");
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
    >
      <ToastBanner
        visible={toast.visible}
        type={toast.type}
        message={toast.message}
        onHide={hideToast}
      />

      <View style={styles.rootTabHeader}>
        <Text style={styles.rootTabHeaderTitle}>Profil</Text>
      </View>

      {/* Profilkort */}
      <Pressable
        onPress={onOpenAccountSettings}
        style={({ pressed }) => [
          styles.profileCard,
          pressed && !uploading ? { opacity: 0.96, transform: [{ scale: 0.997 }] } : null,
        ]}
      >
        <View style={styles.profileLeft}>
          {/* Avatar klikbar */}
          <Pressable
            onPressIn={blockCardPress}
            onPress={() => {
              blockCardPress();
              handlePickAvatar();
            }}
            disabled={uploading}
            style={styles.avatarWrap}
          >
            {photoURL ? (
              <Image
                key={photoURL}
                source={{ uri: photoURL }}
                style={[styles.avatar, { overflow: "hidden" }]}
                onError={() => {
                  if (!uploading) setPhotoURL(null);
                }}
              />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarInitials}>{initialsFrom(displayName)}</Text>
              </View>
            )}

            <View style={styles.avatarEditBadge}>
              <View style={styles.avatarEditCircle}>
                {uploading ? (
                  <ActivityIndicator size="small" />
                ) : (
                  <Feather name="camera" size={12} color={COLORS.accent} />
                )}
              </View>
            </View>
          </Pressable>

          <View style={styles.profileNameWrap}>
            <Text style={styles.profileName} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.profileSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
            <Text style={styles.profileHint} numberOfLines={1}>
              Tryk på billedet for at ændre{uploading ? " • uploader…" : ""}
            </Text>
          </View>
        </View>

        <View style={styles.profileRightBadge}>
          <Feather name="chevron-right" size={18} color={COLORS.muted} />
        </View>
      </Pressable>

      {/* KPI’er */}
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Feather name="briefcase" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{activeCount}</Text>
          <Text style={styles.kpiLabel}>Aktive opgaver</Text>
        </View>

        <View style={styles.kpiCard}>
          <Feather name="check-circle" size={18} color={COLORS.good} />
          <Text style={styles.kpiValue}>{completedCount}</Text>
          <Text style={styles.kpiLabel}>Afsluttede</Text>
        </View>

        <View style={styles.kpiCard}>
          <Feather name="arrow-down-circle" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{DKK(payoutsTotalNet)}</Text>
          <Text style={styles.kpiLabel}>Udbetalt</Text>
        </View>

        <View style={styles.kpiCard}>
          <Feather name="hash" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{payoutsCount}</Text>
          <Text style={styles.kpiLabel}>Udbetalinger</Text>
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
        subtitle={
          chargesEnabled
            ? "Din bankkonto er klar til udbetaling."
            : hasStripe
            ? "Fuldfør Stripe-opsætning for at modtage betaling"
            : "Tilknyt din bankkonto hos Stripe"
        }
        onPress={() => navigation.navigate("ProviderPayouts")}
        right={chargesEnabled ? "Klar" : "Kræver"}
      />

      {/* Historik */}
      <Text style={styles.sectionTitle}>Historik</Text>
      <MenuRow
        icon="check-square"
        title="Færdige opgaver"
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

      <Text style={styles.sectionTitle}>Seneste anmeldelser</Text>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.flex1}>
            <Text style={styles.cardTitle}>Det siger bådejerne</Text>
            <Text style={styles.cardMeta}>
              {reviewCount > 0
                ? `★ ${avgRating.toFixed(1)} · ${reviewCount} ${reviewCount === 1 ? "anmeldelse" : "anmeldelser"}`
                : "Ingen anmeldelser endnu"}
            </Text>
          </View>

          <Pressable onPress={() => navigation.navigate("ProviderReviews")}>
            <Text style={styles.menuRightText}>Se alle</Text>
          </Pressable>
        </View>

        {previewReviews.length === 0 ? (
          <View style={[styles.emptyBox, { marginTop: 14, marginBottom: 0 }]}>
            <Text style={styles.emptyTitle}>Ingen anmeldelser endnu</Text>
            <Text style={styles.emptyText}>Når bådejere anmelder dine færdige opgaver, dukker de op her.</Text>
          </View>
        ) : (
          previewReviews.map((review) => {
            const dateLabel = review?.createdAt
              ? new Date(review.createdAt).toLocaleDateString("da-DK")
              : null;

            return (
              <View key={String(review?.id)} style={[styles.reviewCard, { marginTop: 14, marginBottom: 0 }]}>
                <View style={styles.reviewTopRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.reviewTitle} numberOfLines={1}>
                      {review?.serviceTitle || "Serviceopgave"}
                    </Text>
                    <Text style={styles.reviewMeta}>
                      {dateLabel ? `${dateLabel} · ` : ""}Rating: {(Number(review?.rating) || 0).toFixed(1)}
                    </Text>
                  </View>
                  <Feather name="star" size={18} color={COLORS.star} />
                </View>

                {review?.comment ? (
                  <Text style={styles.reviewText}>{review.comment}</Text>
                ) : (
                  <Text style={styles.reviewTextMuted}>Ingen kommentar.</Text>
                )}
              </View>
            );
          })
        )}
      </View>

      {/* Konto */}
      <Text style={styles.sectionTitle}>Konto</Text>
      <MenuRow
        icon="settings"
        title="Kontoinstillinger"
        subtitle="Konto, sletning og sikkerhed"
        onPress={() => navigation.navigate("ProviderAccountSettings")}
      />
      <MenuRow
        icon="message-circle"
        title="Chatbot"
        subtitle="Stil et spørgsmål til AI"
        onPress={() => navigation.navigate("ProviderChatBot")}
      />
      <MenuRow
        icon="help-circle"
        title="Hjælp & juridisk"
        subtitle="Support, privatliv, vilkår og juridisk"
        onPress={() =>
          navigation.navigate("ProviderHelpLegal", {
            SUPPORT_URL,
            PRIVACY_URL,
            TERMS_URL,
            LEGAL_URL,
            SUPPORT_EMAIL,
          })
        }
      />
    </ScrollView>
  );
}
