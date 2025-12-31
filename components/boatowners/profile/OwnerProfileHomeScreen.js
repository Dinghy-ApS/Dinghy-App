import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Alert,
  Image,
  Platform,
  ActionSheetIOS,
  Linking,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";

import { supabase } from "../../../supabase";
import DeleteAccountSection from "../../shared/DeleteAccountSection";
import { logout } from "../../../services/authService";
import { getBoats } from "../../../services/boatsService";
import { listenOwnerRequestsSafe } from "../../../services/requestsService";
import styles, { colors } from "../../../styles/boatowners/profile/ownerProfileHomeStyles";

/* Link-konstanter */
const SUPPORT_URL = "https://www.harborhub.me/";
const PRIVACY_URL = "https://www.harborhub.me/privacy.html";
const TERMS_URL = "https://www.harborhub.me/terms.html";
const SUPPORT_EMAIL = "support@harborhub.me";

const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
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

export default function OwnerProfileHomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  const [uploading, setUploading] = useState(false);

  // auth user
  const [user, setUser] = useState(null);
  const uid = user?.id || null;

  // reactive avatar
  const [photoURL, setPhotoURL] = useState(null);

  // stats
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

  // listen requests (owner)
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

  // refresh boats count when screen focused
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

  const initials = useMemo(() => {
    const name = user?.user_metadata?.full_name || user?.email || "";
    const parts = String(name).trim().split(/\s+/).slice(0, 2);
    if (!parts.length || !parts[0]) return "🙂";
    return parts.map((p) => p?.[0]?.toUpperCase() || "").join("");
  }, [user?.user_metadata?.full_name, user?.email]);

  const displayName = user?.user_metadata?.full_name || "Bådejer";
  const email = user?.email || "";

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

  // ---- Upload helpers ----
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

    const bust = `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
    return bust;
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

  const handleLogout = async () => {
    try {
      await logout();
      Alert.alert("Logget ud", "Du er nu logget ud.");
    } catch (err) {
      console.error("Fejl ved log ud:", err);
      Alert.alert("Fejl", "Kunne ikke logge ud, prøv igen.");
    }
  };

  const bottomPad = tabBarHeight + insets.bottom + 16;
  const openURL = (url) => Linking.openURL(url);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: bottomPad }]}>
        {/* Header */}
        <Text style={styles.pageTitle}>Min profil</Text>

        {/* Profile card */}
        <Pressable
          onPress={() => navigation.navigate("OwnerPersonalDetails")}
          style={({ pressed }) => [styles.profileCard, pressed && styles.profileCardPressed]}
        >
          <Pressable
            onPress={handlePickAvatar}
            disabled={uploading}
            style={({ pressed }) => [styles.avatar, pressed && styles.avatarPressed]}
          >
            {photoURL ? (
              <Image key={photoURL} source={{ uri: photoURL }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarInitials}>{initials}</Text>
            )}
            <View style={styles.avatarEditBadge}>
              <View style={styles.avatarEditCircle}>
                <Ionicons name="camera" size={13} color={colors.primary} />
              </View>
            </View>
          </Pressable>

          <View style={styles.profileText}>
            <Text style={styles.profileName} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.profileEmail} numberOfLines={1}>
              {email}
            </Text>
            <Text style={styles.profileHint} numberOfLines={1}>
              Tryk for personlige detaljer{uploading ? " • uploader…" : ""}
            </Text>
          </View>

          <Ionicons name="chevron-forward" size={18} color={colors.iconMuted} />
        </Pressable>

        {/* Stats */}
        <View style={styles.statsCard}>
          <View style={styles.statsRow}>
            <StatBox label="Både" value={String(boatsCount)} loading={loadingStats} />
            <StatBox label="Åbne" value={String(stats.open)} loading={loadingStats} />
          </View>
          <View style={styles.statsRow}>
            <StatBox label="I gang" value={String(stats.ongoing)} loading={loadingStats} />
            <StatBox label="Afsluttet" value={String(stats.done)} loading={loadingStats} />
          </View>
          <View style={[styles.statsRow, { marginTop: 10 }]}>
            <StatBoxWide
              label="Betalt i alt"
              value={DKK(stats.paidTotal)}
              loading={loadingStats}
            />
          </View>
        </View>

        {/* Menu */}
        <View style={styles.card}>
          <MenuRow
            icon="boat-outline"
            label="Mine både"
            onPress={() => navigation.navigate("OwnerBoats")}
          />
          <Separator />
          <MenuRow
            icon="checkmark-done-outline"
            label="Afsluttede opgaver"
            onPress={() => navigation.navigate("OwnerHistory")}
          />
          <Separator />
          <MenuRow
            icon="chatbubble-ellipses-outline"
            label="Chatbot"
            onPress={() => navigation.navigate("OwnerChatBot")}
          />
        </View>

        {/* Hjælp & juridisk */}
        <View style={[styles.card, styles.cardSpacer]}>
          <Text style={styles.helpTitle}>Hjælp & juridisk</Text>

          <View style={styles.supportRow}>
            <TouchableOpacity onPress={() => openURL(SUPPORT_URL)} style={styles.supportBtn}>
              <Text style={styles.supportBtnText}>Support</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openURL(PRIVACY_URL)} style={styles.supportBtn}>
              <Text style={styles.supportBtnText}>Privatliv</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openURL(TERMS_URL)} style={styles.supportBtn}>
              <Text style={styles.supportBtnText}>Vilkår</Text>
            </TouchableOpacity>
          </View>

          <Pressable onPress={() => openURL(`mailto:${SUPPORT_EMAIL}`)} style={styles.supportEmailLink}>
            <Text style={styles.supportEmailText}>Skriv til {SUPPORT_EMAIL}</Text>
          </Pressable>
        </View>

        {/* Log ud */}
        <View style={styles.logoutCard}>
          <Pressable
            onPress={handleLogout}
            style={({ pressed }) => [styles.logoutGhost, pressed && styles.logoutGhostPressed]}
          >
            <Ionicons name="log-out-outline" size={18} color={colors.danger} />
            <Text style={styles.logoutGhostText}>Log ud</Text>
          </Pressable>
        </View>

        {/* Slet konto */}
        <DeleteAccountSection style={styles.deleteSection} />
      </ScrollView>
    </SafeAreaView>
  );
}

/* --- UI bits --- */
function MenuRow({ icon, label, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: "#e2e8f0" }}
      style={({ pressed }) => [styles.itemRow, pressed && styles.itemRowPressed]}
    >
      <View style={styles.itemIconWrap}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <Text style={styles.itemLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.iconMuted} style={styles.itemChevron} />
    </Pressable>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

function StatBox({ label, value, loading }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statLabel}>{label}</Text>
      {loading ? <ActivityIndicator /> : <Text style={styles.statValue}>{value}</Text>}
    </View>
  );
}

function StatBoxWide({ label, value, loading }) {
  return (
    <View style={styles.statBoxWide}>
      <Text style={styles.statLabel}>{label}</Text>
      {loading ? <ActivityIndicator /> : <Text style={styles.statValue}>{value}</Text>}
    </View>
  );
}
