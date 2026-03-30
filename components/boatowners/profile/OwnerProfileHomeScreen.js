// components/boatowners/profile/OwnerProfileHomeScreen.js
import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  View,
  Text,
  Pressable,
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
import DinghyAlert from "../../../services/DinghyAlert";
import { listenBoats } from "../../../services/boatsService";
import { listenOwnerRequestsSafe, getRequestsByOwner } from "../../../services/requestsService";
import { uploadAvatar, saveAvatarToUserMetadata } from "../../../services/profile/avatarService";
import styles, { COLORS } from "../../../styles/boatowners/profile/ownerProfileHomeStyles";
import MenuRow from "../../shared/profile/MenuRow";

function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["open", "åben", "aaben", "aben"].includes(s)) return "open";
  if (["assigned", "tildelt"].includes(s)) return "assigned";
  if (["in_progress", "in-progress", "i_gang", "i-gang", "igang"].includes(s)) return "in_progress";
  if (["completed", "done", "closed", "afsluttet"].includes(s)) return "completed";
  if (["paid", "betalt"].includes(s)) return "paid";
  if (["reviewed", "anmeldt"].includes(s)) return "reviewed";
  if (["cancelled", "canceled", "annulleret"].includes(s)) return "cancelled";
  return s || "open";
}

function initialsFrom(s = "") {
  const parts = String(s).trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] || "";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] : "";
  return (a + b).toUpperCase() || "—";
}

function isRemoteUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("http://") || s.startsWith("https://");
}
function isLocalFileUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("file://");
}
function isDataUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("data:image/");
}

function makeCacheBustedUrl(url, updatedAt) {
  const u = String(url || "").trim();
  if (!u) return null;
  if (isLocalFileUrl(u) || isDataUrl(u)) return u;
  const t = updatedAt ? new Date(updatedAt).getTime() : Date.now();
  const sep = u.includes("?") ? "&" : "?";
  return `${u}${sep}t=${t}`;
}

async function persistOwnerAvatarPath({ uid, avatar_path }) {
  if (!uid || !avatar_path) return;

  const payload = {
    profile_id: uid,
    avatar_path: String(avatar_path),
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("owners")
    .upsert(payload, { onConflict: "profile_id" });

  if (error) throw new Error(error.message || "Kunne ikke gemme owner avatar_path.");
}

async function resolveAvatarFromUser(u) {
  const meta = u?.user_metadata || {};
  const avatar_url = meta?.avatar_url || null;
  const avatar_path = meta?.avatar_path || null;
  const updatedAt = meta?.avatar_updated_at || null;

  if (avatar_url && (isRemoteUrl(avatar_url) || isLocalFileUrl(avatar_url) || isDataUrl(avatar_url))) {
    return makeCacheBustedUrl(avatar_url, updatedAt);
  }

  if (avatar_path && !isRemoteUrl(avatar_path) && !isLocalFileUrl(avatar_path) && !isDataUrl(avatar_path)) {
    const { data } = supabase.storage.from("avatars").getPublicUrl(String(avatar_path));
    const pub = data?.publicUrl || null;
    if (pub) return makeCacheBustedUrl(pub, updatedAt);
  }

  return null;
}

export default function OwnerProfileHomeScreen({ navigation }) {
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  const [uploading, setUploading] = useState(false);
  const [user, setUser] = useState(null);
  const uid = user?.id || null;
  const [photoURL, setPhotoURL] = useState(null);

  const hydrateCurrentUser = React.useCallback(async (aliveCheck = () => true) => {
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      const u = data?.user || null;
      if (!aliveCheck()) return;
      setUser(u);
      const resolved = await resolveAvatarFromUser(u);
      if (!aliveCheck()) return;
      setPhotoURL(resolved);
    } catch {
      if (!aliveCheck()) return;
      setUser(null);
      setPhotoURL(null);
    }
  }, []);

  // User og avatar — beholdes som state da user_metadata bruges til avatar-logik
  useEffect(() => {
    let alive = true;
    hydrateCurrentUser(() => alive);
    return () => { alive = false; };
  }, [hydrateCurrentUser]);

  useFocusEffect(
    React.useCallback(() => {
      let alive = true;
      hydrateCurrentUser(() => alive);
      return () => {
        alive = false;
      };
    }, [hydrateCurrentUser])
  );

  // Requests — delt cache med OwnerJobsScreen (ingen ekstra DB-kald ved navigation)
  const { data: requests = [], isPending: isPendingRequests } = useQuery({
    queryKey: ["ownerRequests", uid],
    queryFn: () => getRequestsByOwner(uid),
    enabled: !!uid,
    staleTime: 5 * 60 * 1000,
  });

  // Både — delt cache med OwnerBoatsScreen
  const { data: boats = [], isPending: isPendingBoats } = useQuery({
    queryKey: ["ownerBoats", uid],
    queryFn: async () => {
      const { data } = await supabase
        .from("boats")
        .select("id, name, type, model, image_path, length, year")
        .eq("owner_id", uid)
        .order("created_at", { ascending: false });
      return data || [];
    },
    enabled: !!uid,
    staleTime: 5 * 60 * 1000,
  });

  const boatsCount = boats.length;
  const loadingStats = isPendingRequests || isPendingBoats;

  // Realtime: opdater cachen direkte så KPI-tallene er live
  useEffect(() => {
    if (!uid) return;
    const unsub = listenOwnerRequestsSafe(
      uid,
      (list) => queryClient.setQueryData(["ownerRequests", uid], Array.isArray(list) ? list : []),
      () => {}
    );
    return () => unsub?.();
  }, [uid, queryClient]);

  useEffect(() => {
    if (!uid) return;
    return listenBoats(
      uid,
      (list) => queryClient.setQueryData(["ownerBoats", uid], Array.isArray(list) ? list : []),
      () => {}
    );
  }, [uid, queryClient]);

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

    return { open, ongoing, done };
  }, [requests]);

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
      DinghyAlert.show("Ikke logget ind", "Log ind for at ændre profilbillede.", { type: "info" });
      return;
    }
    if (!uri || uploading) return;

    const previous = photoURL;
    setPhotoURL(uri);
    setUploading(true);

    try {
      const { avatar_path, avatar_url } = await uploadAvatar({ uid, localUri: uri });
      const updatedUser = await saveAvatarToUserMetadata({ avatar_path, avatar_url });
      await persistOwnerAvatarPath({ uid, avatar_path });

      if (updatedUser) {
        setUser(updatedUser);
        const resolved = await resolveAvatarFromUser(updatedUser);
        setPhotoURL(resolved || makeCacheBustedUrl(avatar_url, Date.now()));
      } else {
        setPhotoURL(makeCacheBustedUrl(avatar_url, Date.now()));
      }

      DinghyAlert.show("Profilbillede opdateret", "Dit profilbillede er gemt.", { type: "success" });
    } catch (e) {
      console.error("Owner avatar upload failed:", e);
      setPhotoURL(previous || null);
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke opdatere profilbilledet.", { type: "danger" });
    } finally {
      setUploading(false);
    }
  }

  async function handlePickAvatar() {
    if (!uid) {
      DinghyAlert.show("Ikke logget ind", "Log ind for at ændre profilbillede.", { type: "info" });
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
        title: "Vælg kilde",
        actions: [
          { label: "Tag billede", onPress: onCamera },
          { label: "Vælg fra arkiv", onPress: onLibrary },
          { label: "Annullér", style: "cancel", onPress: () => {} },
        ],
      });
    }
  }

  const bottomPad = tabBarHeight + insets.bottom + 16;

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScrollView
        style={styles.screen}
        // ✅ Ryk indholdet op ved at bruge contentPadding med mindre top-padding
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
      >
        <View style={styles.rootTabHeader}>
          <Text style={styles.rootTabHeaderTitle}>Profil</Text>
        </View>

        <Pressable
          onPress={() => navigation.navigate("OwnerPersonalDetails")}
          style={({ pressed }) => [styles.profileCard, pressed && styles.profileCardPressed]}
        >
          <View style={styles.profileLeft}>
            <Pressable onPress={handlePickAvatar} disabled={uploading} style={styles.avatarWrap}>
              {photoURL ? (
                <Image
                  key={String(photoURL)}
                  source={{ uri: String(photoURL) }}
                  style={styles.avatar}
                />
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
        </View>

        <Text style={styles.sectionTitle}>Din hverdag</Text>
        <MenuRow icon="anchor" title="Mine både" subtitle="Dine registrerede både" onPress={() => navigation.navigate("OwnerBoats")} />
        <MenuRow icon="book-open" title="Digital servicebog" subtitle="Servicehistorik og vedligeholdelse" onPress={() => navigation.navigate("OwnerServiceBookHome")} />

        <Text style={[styles.sectionTitle, { marginTop: 14 }]}>Historik</Text>
        <MenuRow
          icon="check-circle"
          title="Afsluttede opgaver"
          subtitle="Betalte og lukkede opgaver"
          onPress={() => navigation.navigate("OwnerHistory")}
        />

        <Text style={[styles.sectionTitle, { marginTop: 14 }]}>Konto</Text>
        <MenuRow icon="message-circle" title="Chatbot" subtitle="Stil et spørgsmål til AI" onPress={() => navigation.navigate("OwnerChatBot")} />
        <MenuRow icon="help-circle" title="Hjælp & juridisk" subtitle="Support, privatliv, vilkår" onPress={() => navigation.navigate("OwnerHelpLegal")} />
        <MenuRow icon="settings" title="Kontoindstillinger" subtitle="Log ud og kontoadministration" onPress={() => navigation.navigate("OwnerAccountSettings")} />
      </ScrollView>
    </SafeAreaView>
  );
}
