// components/boatowners/profile/OwnerProfileHomeScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Alert,
  Image,
  Platform,
  ActionSheetIOS,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";

import { supabase } from "../../../supabase";
import { getBoats } from "../../../services/boatsService";
import { listenOwnerRequestsSafe } from "../../../services/requestsService";
import styles, { COLORS } from "../../../styles/boatowners/profile/ownerProfileHomeStyles";

const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", { style: "currency", currency: "DKK", maximumFractionDigits: 0 }).format(Number(n))
    : "—";

function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["open", "åben", "aaben", "aben"].includes(s)) return "open";
  if (["assigned", "tildelt"].includes(s)) return "assigned";
  if (["in_progress", "in-progress", "i_gang", "i-gang", "igang"].includes(s)) return "in_progress";
  if (["completed", "done", "closed", "afsluttet"].includes(s)) return "completed";
  if (["paid", "betalt"].includes(s)) return "paid";
  if (["reviewed", "anmeldt"].includes(s)) return "reviewed";
  return s || "open";
}

function initialsFrom(s = "") {
  const parts = String(s).trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] || "";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] : "";
  return (a + b).toUpperCase() || "—";
}

export default function OwnerProfileHomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  const [uploading, setUploading] = useState(false);
  const [user, setUser] = useState(null);
  const uid = user?.id || null;

  const [photoURL, setPhotoURL] = useState(null);

  const [boatsCount, setBoatsCount] = useState(0);
  const [requests, setRequests] = useState([]);
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const u = data?.user || null;
        if (!alive) return;
        setUser(u);
        setPhotoURL(u?.user_metadata?.avatar_url || null);
      } catch {
        if (!alive) return;
        setUser(null);
        setPhotoURL(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // live requests
  useEffect(() => {
    if (!uid) {
      setRequests([]);
      setLoadingStats(false);
      return;
    }

    setLoadingStats(true);
    const unsub = listenOwnerRequestsSafe(
      uid,
      (list) => {
        setRequests(Array.isArray(list) ? list : []);
        setLoadingStats(false);
      },
      () => setLoadingStats(false)
    );

    return () => unsub?.();
  }, [uid]);

  // boats count
  const refreshBoatsCount = useCallback(async () => {
    if (!uid) return;
    try {
      const list = await getBoats(uid);
      setBoatsCount(Array.isArray(list) ? list.length : 0);
    } catch {
      setBoatsCount(0);
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      refreshBoatsCount();
    }, [refreshBoatsCount])
  );

  const displayName = user?.user_metadata?.full_name || "Bådejer";
  const email = user?.email || "";
  const initials = useMemo(() => initialsFrom(displayName || email), [displayName, email]);

  const stats = useMemo(() => {
    const list = Array.isArray(requests) ? requests : [];
    const open = list.filter((r) => normalizeStatus(r?.status) === "open").length;

    const ongoing = list.filter((r) => {
      const s = normalizeStatus(r?.status);
      return s === "assigned" || s === "in_progress";
    }).length;

    const done = list.filter((r) => {
      const s = normalizeStatus(r?.status);
      return s === "completed" || s === "paid" || s === "reviewed";
    }).length;

    const paidTotal = list.reduce((sum, r) => {
      const s = normalizeStatus(r?.status);
      const isPaid = s === "paid" || s === "reviewed" || !!r?.payment?.succeededAt;
      if (!isPaid) return sum;
      const price = Number(r?.acceptedPrice ?? r?.accepted_price ?? 0);
      return Number.isFinite(price) ? sum + price : sum;
    }, 0);

    return { open, ongoing, done, paidTotal };
  }, [requests]);

  // --- avatar upload helpers ---
  function guessExtFromUri(uri) {
    try {
      const clean = String(uri || "").split("?")[0];
      const m = clean.match(/\.([a-zA-Z0-9]+)$/);
      const ext = (m?.[1] || "jpg").toLowerCase();
      if (!["jpg", "jpeg", "png", "webp"].includes(ext)) return "jpg";
      return ext === "jpeg" ? "jpg" : ext;
    } catch {
      return "jpg";
    }
  }

  async function pickFromLibrary() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Tilladelse mangler", "Giv adgang til billeder for at uploade et profilfoto.");
      return null;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (res.canceled) return null;
    return res.assets?.[0]?.uri || null;
  }

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Tilladelse kræves", "Du skal give adgang til kameraet.");
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.85,
      aspect: [1, 1],
    });
    if (res.canceled) return null;
    return res.assets?.[0]?.uri || null;
  }

  async function uploadAvatarToSupabase(localUri) {
    if (!uid) throw new Error("Ikke logget ind.");
    const ext = guessExtFromUri(localUri);
    const contentType = `image/${ext === "jpg" ? "jpeg" : ext}`;

    const res = await fetch(localUri);
    const arrayBuffer = await res.arrayBuffer();

    const filePath = `${uid}/avatar.${ext}`;
    const { error: upErr } = await supabase.storage.from("avatars").upload(filePath, arrayBuffer, {
      contentType,
      upsert: true,
    });
    if (upErr) throw upErr;

    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(filePath);
    const url = pub?.publicUrl || null;
    if (!url) throw new Error("Kunne ikke hente public URL til avatar.");

    return `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
  }

  async function handlePickAvatar() {
    if (!uid) {
      Alert.alert("Ikke logget ind", "Log ind for at ændre profilbillede.");
      return;
    }

    try {
      const chooseAndHandle = async (source) => {
        const uri = source === "camera" ? await takePhoto() : await pickFromLibrary();
        if (!uri) return;

        const previous = photoURL;
        setPhotoURL(uri);
        setUploading(true);

        try {
          const avatarUrl = await uploadAvatarToSupabase(uri);

          const { error: metaErr } = await supabase.auth.updateUser({
            data: { ...(user?.user_metadata || {}), avatar_url: avatarUrl },
          });
          if (metaErr) throw metaErr;

          setPhotoURL(avatarUrl);

          const { data: fresh } = await supabase.auth.getUser();
          setUser(fresh?.user || user);

          Alert.alert("Profilbillede opdateret", "Dit profilbillede er gemt.");
        } catch (e) {
          setPhotoURL(previous || null);
          throw e;
        } finally {
          setUploading(false);
        }
      };

      if (Platform.OS === "ios") {
        ActionSheetIOS.showActionSheetWithOptions(
          { options: ["Tag billede", "Vælg fra arkiv", "Annullér"], cancelButtonIndex: 2 },
          (btn) => {
            if (btn === 0) chooseAndHandle("camera");
            else if (btn === 1) chooseAndHandle("library");
          }
        );
      } else {
        Alert.alert(
          "Vælg kilde",
          undefined,
          [
            { text: "Tag billede", onPress: () => chooseAndHandle("camera") },
            { text: "Vælg fra arkiv", onPress: () => chooseAndHandle("library") },
            { text: "Annullér", style: "cancel" },
          ],
          { cancelable: true }
        );
      }
    } catch (e) {
      console.error(e);
      Alert.alert("Fejl", e?.message || "Kunne ikke opdatere profilbilledet.");
      setUploading(false);
    }
  }

  const bottomPad = tabBarHeight + insets.bottom + 16;

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}>
        <Text style={styles.pageTitle}>Min profil</Text>

        {/* Profilkort */}
        <Pressable
          onPress={() => navigation.navigate("OwnerPersonalDetails")}
          style={({ pressed }) => [styles.profileCard, pressed && styles.profileCardPressed]}
        >
          <View style={styles.profileLeft}>
            <Pressable onPress={handlePickAvatar} disabled={uploading} style={styles.avatarWrap}>
              {photoURL ? (
                <Image source={{ uri: photoURL }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitials}>{initials}</Text>
                </View>
              )}

              <View style={styles.avatarEditBadge}>
                <View style={styles.avatarEditCircle}>
                  <Ionicons name="camera" size={13} color={COLORS.accent} />
                </View>
              </View>
            </Pressable>

            <View style={styles.profileNameWrap}>
              <Text style={styles.profileName} numberOfLines={1}>
                {displayName}
              </Text>
              <Text style={styles.profileSubtitle} numberOfLines={1}>
                {email || "—"}
              </Text>
              <Text style={styles.profileHint} numberOfLines={1}>
                Tryk for personlige detaljer{uploading ? " • uploader…" : ""}
              </Text>
            </View>
          </View>

          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </Pressable>

        {/* KPI / Stats (lavere kasser + større icons + rigtige icons) */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <Ionicons name="boat-outline" size={22} color={COLORS.accent} style={styles.kpiIcon} />
            {loadingStats ? <ActivityIndicator /> : <Text style={styles.kpiValue}>{boatsCount}</Text>}
            <Text style={styles.kpiLabel}>Både</Text>
          </View>

          <View style={styles.kpiCard}>
            <Ionicons name="time-outline" size={22} color={COLORS.accent} style={styles.kpiIcon} />
            {loadingStats ? <ActivityIndicator /> : <Text style={styles.kpiValue}>{stats.open}</Text>}
            <Text style={styles.kpiLabel}>Åbne</Text>
          </View>

          <View style={styles.kpiCard}>
            <Ionicons name="play-circle-outline" size={22} color={COLORS.accent} style={styles.kpiIcon} />
            {loadingStats ? <ActivityIndicator /> : <Text style={styles.kpiValue}>{stats.ongoing}</Text>}
            <Text style={styles.kpiLabel}>I gang</Text>
          </View>

          <View style={styles.kpiCard}>
            <Ionicons name="checkmark-circle-outline" size={22} color={COLORS.accent} style={styles.kpiIcon} />
            {loadingStats ? <ActivityIndicator /> : <Text style={styles.kpiValue}>{stats.done}</Text>}
            <Text style={styles.kpiLabel}>Afsluttet</Text>
          </View>

          <View style={styles.kpiCardWide}>
            <Ionicons name="download-outline" size={22} color={COLORS.accent} style={styles.kpiIcon} />
            {loadingStats ? <ActivityIndicator /> : <Text style={styles.kpiValueWide}>{DKK(stats.paidTotal)}</Text>}
            <Text style={styles.kpiLabel}>Betalt i alt</Text>
          </View>
        </View>

        {/* Menu – INDIVIDUELT som mekaniker */}
        <Text style={styles.sectionTitle}>Din hverdag</Text>
        <MenuRow icon="boat-outline" label="Mine både" onPress={() => navigation.navigate("OwnerBoats")} />
        <MenuRow icon="book-outline" label="Digital servicebog" onPress={() => navigation.navigate("OwnerServiceBookHome")} />

        <Text style={[styles.sectionTitle, { marginTop: 14 }]}>Historik</Text>
        <MenuRow icon="checkmark-done-outline" label="Afsluttede opgaver" onPress={() => navigation.navigate("OwnerHistory")} />

        <Text style={[styles.sectionTitle, { marginTop: 14 }]}>Konto</Text>
        <MenuRow icon="chatbubble-ellipses-outline" label="Chatbot" onPress={() => navigation.navigate("OwnerChatBot")} />
        <MenuRow icon="help-circle-outline" label="Hjælp & juridisk" onPress={() => navigation.navigate("OwnerHelpLegal")} />
        <MenuRow icon="settings-outline" label="Kontoindstillinger" onPress={() => navigation.navigate("OwnerAccountSettings")} />
      </ScrollView>
    </SafeAreaView>
  );
}

/* ---------- MenuRow (individuelt card med shadow/radius) ---------- */
function MenuRow({ icon, label, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
      <View style={styles.menuIconWrap}>
        <Ionicons name={icon} size={18} color={COLORS.accent} />
      </View>

      <Text style={styles.menuTitle}>{label}</Text>

      <Ionicons name="chevron-forward" size={18} color={COLORS.muted} style={{ marginLeft: "auto" }} />
    </Pressable>
  );
}