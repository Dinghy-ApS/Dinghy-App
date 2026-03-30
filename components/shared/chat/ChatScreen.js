// components/shared/chat/ChatScreen.js
import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  ScrollView,
  Pressable,
  ActionSheetIOS,
  Keyboard,
  StyleSheet,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../../supabase";
import DinghyAlert from "../../../services/DinghyAlert";
import { containsBypassKeyword } from "../../../constants/bypassKeywords";
import {
  fetchConversationsForUser,
  listenMessages,
  sendMessage,
  startConversation,
} from "../../../services/chatService";
import ToastBanner from "../profile/ToastBanner";
import styles from "../../../styles/shared/chat/chatScreenStyles";

const bypassStyles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FEF9C3",
    borderWidth: 1,
    borderColor: "#F59E0B",
    borderRadius: 8,
    padding: 12,
    marginHorizontal: 12,
    marginBottom: 6,
    gap: 8,
  },
  icon: { marginTop: 1 },
  text: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: "#92400E",
    fontWeight: "500",
  },
});
import { useHeaderHeight } from "@react-navigation/elements";
import ProfileAvatar from "../requests/ProfileAvatar";
/* -----------------------------
   Helpers
------------------------------ */
function toDateMaybe(v) {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d) ? null : d;
}

function timeLabel(ts) {
  const d = toDateMaybe(ts);
  if (!d) return "";
  return new Intl.DateTimeFormat("da-DK", { hour: "2-digit", minute: "2-digit" }).format(d);
}

function inferTypeFromPath(p) {
  const clean = String(p || "").split("?")[0];
  const ext = (clean.split(".").pop() || "").toLowerCase();
  if (["mp4", "mov", "m4v", "webm"].includes(ext)) return "video";
  return "image";
}

function normalizeName(v, { allowGeneric = false } = {}) {
  const s = String(v || "").trim();
  if (!s) return null;

  const n = s.toLowerCase();
  const generic =
    n === "chat" ||
    n === "modpart" ||
    n === "samtale" ||
    n === "mekaniker" ||
    n === "bådejer";

  if (generic && !allowGeneric) return null;
  return s;
}

function normalizeAvatarValue(v) {
  const s = String(v || "").trim();
  return s || null;
}

function pickAvatar(row) {
  const r = row && typeof row === "object" ? row : {};
  return (
    r.avatar_url ??
    r.avatarUrl ??
    r.avatar_path ??
    r.avatarPath ??
    r.avatar_key ??
    r.avatarKey ??
    r.profile_image ??
    r.profileImage ??
    r.profile_image_url ??
    r.profileImageUrl ??
    r.image_url ??
    r.imageUrl ??
    r.photo_url ??
    r.photoUrl ??
    r.picture_url ??
    r.pictureUrl ??
    r.picture ??
    r.photo ??
    r.image ??
    null
  );
}

/**
 * Extract payload from stored message.
 * Supports:
 * - item.text as normal string (old)
 * - item.text as JSON string:
 *    {"text":"...","image_path":"..."} (legacy)
 *    {"text":"...","media":[{"path":"...","type":"image|video"}]} (new)
 * - item.text as object (historic buggy)
 */
function extractMessagePayload(item) {
  const raw = item?.text;

  const normalizeMedia = (val) => {
    const out = [];

    if (Array.isArray(val?.media)) {
      for (const m of val.media) {
        const path = m?.path || m?.uri || m?.url || null;
        if (!path) continue;
        const type =
          m?.type === "video"
            ? "video"
            : m?.type === "image"
            ? "image"
            : inferTypeFromPath(path);
        out.push({ path, type });
      }
    }

    if (!out.length && typeof val?.media_path === "string") {
      const path = val.media_path;
      const type =
        val?.media_type === "video"
          ? "video"
          : val?.media_type === "image"
          ? "image"
          : inferTypeFromPath(path);
      out.push({ path, type });
    }

    if (!out.length && typeof val?.image_path === "string" && val.image_path) {
      out.push({ path: val.image_path, type: "image" });
    }

    if (!out.length && typeof val?.video_path === "string" && val.video_path) {
      out.push({ path: val.video_path, type: "video" });
    }

    const seen = new Set();
    return out.filter((x) => {
      const k = String(x.path);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };

  if (raw && typeof raw === "object") {
    return {
      text: typeof raw.text === "string" ? raw.text : "",
      media: normalizeMedia(raw),
    };
  }

  if (typeof raw === "string") {
    const s = raw.trim();
    if (s.startsWith("{") && s.endsWith("}")) {
      try {
        const parsed = JSON.parse(s);
        if (parsed && typeof parsed === "object") {
          return {
            text: typeof parsed.text === "string" ? parsed.text : "",
            media: normalizeMedia(parsed),
          };
        }
      } catch {}
    }
    return { text: raw, media: [] };
  }

  return { text: "", media: [] };
}

/* -----------------------------
   Upload helpers (RN-safe)
------------------------------ */
const CHAT_BUCKET = "requests"; // samme bucket som requests
const MAX_CHAT_MEDIA = 6;

function guessExtFromUri(uri, fallback = "jpg") {
  const clean = String(uri || "").split("?")[0];
  const ext = (clean.split(".").pop() || "").toLowerCase();
  if (!ext || ext.includes("/")) return fallback;
  if (ext === "jpeg") return "jpg";
  return ext;
}

function contentTypeFromExt(ext) {
  const e = (ext || "").toLowerCase();

  if (e === "jpg" || e === "jpeg") return "image/jpeg";
  if (e === "png") return "image/png";
  if (e === "webp") return "image/webp";
  if (e === "heic") return "image/heic";

  if (e === "mp4" || e === "m4v") return "video/mp4";
  if (e === "mov") return "video/quicktime";
  if (e === "webm") return "video/webm";

  return "application/octet-stream";
}

function normalizePickedAssets(assets = []) {
  return (assets || [])
    .filter((a) => a?.uri)
    .map((a) => ({
      uri: a.uri,
      type: a.type === "video" ? "video" : "image",
    }));
}

async function uploadChatMediaToSupabase(asset, myId, chatId) {
  if (!asset?.uri) return null;
  if (!myId) throw new Error("Mangler myId til upload.");
  if (!chatId) throw new Error("Mangler chatId til upload.");

  const type = asset.type === "video" ? "video" : "image";
  const ext = guessExtFromUri(asset.uri, type === "video" ? "mp4" : "jpg");
  const contentType = contentTypeFromExt(ext);

  const filePath = `${myId}/chats/${chatId}/${Date.now()}.${ext}`;

  const resp = await fetch(asset.uri);
  const arrayBuffer = await resp.arrayBuffer();

  const { error } = await supabase.storage.from(CHAT_BUCKET).upload(filePath, arrayBuffer, {
    contentType,
    upsert: false,
    cacheControl: "3600",
  });

  if (error) throw error;
  return { path: filePath, type };
}

async function signedUrlForPath(path) {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(CHAT_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) return null;
  return data?.signedUrl ?? null;
}

/* -----------------------------
   UI: Media carousel i en bubble
------------------------------ */
function ChatMessageMediaCarousel({ mediaResolved = [], onPressMedia }) {
  const scrollRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(0);

  const onLayout = useCallback(
    (e) => {
      const w = e?.nativeEvent?.layout?.width;
      if (w && w !== width) setWidth(w);
    },
    [width]
  );

  const onMomentumEnd = useCallback(
    (e) => {
      const x = e?.nativeEvent?.contentOffset?.x || 0;
      const w = width || 1;
      const idx = Math.round(x / w);
      setActive(idx);
    },
    [width]
  );

  if (!mediaResolved.length) return null;

  return (
    <View style={styles.msgMediaWrap} onLayout={onLayout}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        scrollEventThrottle={16}
        contentContainerStyle={styles.msgMediaScroll}
      >
        {mediaResolved.map((m, idx) => {
          const w = width || "100%";
          return (
            <Pressable
              key={m.id}
              style={[styles.msgMediaSlide, { width: w }]}
              onPress={() => onPressMedia?.({ index: idx, item: m, resolved: mediaResolved })}
            >
              {m.type === "video" ? (
                <View style={styles.msgVideoPreview}>
                  <View style={styles.msgPlayBadge}>
                    <Ionicons name="play" size={18} color="rgba(255,255,255,0.95)" />
                  </View>
                  <Ionicons name="play-circle" size={56} color="rgba(255,255,255,0.95)" />
                  <Text style={styles.msgVideoText}>Afspil video</Text>
                  <Text style={styles.msgVideoSubText}>Tryk for fullscreen</Text>
                </View>
              ) : (
                <>
                  <Image source={{ uri: m.uri }} style={styles.msgMediaImage} resizeMode="cover" />
                  <View style={styles.msgZoomBadge}>
                    <Ionicons name="search" size={14} color="rgba(0,0,0,0.75)" />
                    <Text style={styles.msgZoomText}>Zoom</Text>
                  </View>
                </>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {mediaResolved.length > 1 && (
        <>
          <View style={styles.msgDotsWrap}>
            {mediaResolved.map((_, i) => (
              <View
                key={`dot_${i}`}
                style={[styles.msgDot, i === active ? styles.msgDotActive : styles.msgDotInactive]}
              />
            ))}
          </View>

          <View style={styles.msgCounterWrap}>
            <Text style={styles.msgCounterText}>
              {Math.min(active + 1, mediaResolved.length)}/{mediaResolved.length}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

export default function ChatScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const { chatId: chatIdFromRoute, jobId, ownerId, providerId, otherName, otherAvatar } =
    route.params || {};

  const [myId, setMyId] = useState(null);
  const [chatId, setChatId] = useState(chatIdFromRoute || null);
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(true);

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState({ visible: false, type: "warning", message: "" });

  const [mediaAssets, setMediaAssets] = useState([]); // [{ uri, type }]
  const [uploading, setUploading] = useState(false);

  const [showBypassWarning, setShowBypassWarning] = useState(false);
  const bypassWarningTimer = useRef(null);

  const [urlByPath, setUrlByPath] = useState({});
  const [resolvedOtherName, setResolvedOtherName] = useState(null);
  const [resolvedOtherAvatar, setResolvedOtherAvatar] = useState(null);
  const [myProfileName, setMyProfileName] = useState(null);
  const [myProfileAvatar, setMyProfileAvatar] = useState(null);

  const flatRef = useRef(null);

  const routeOtherName = useMemo(() => normalizeName(otherName, { allowGeneric: true }), [otherName]);
  const routeOtherAvatar = useMemo(() => normalizeAvatarValue(otherAvatar), [otherAvatar]);

  const headerTitle = useMemo(
    () => resolvedOtherName || routeOtherName || "Chat",
    [resolvedOtherName, routeOtherName]
  );
  const headerAvatar = useMemo(
    () => resolvedOtherAvatar || routeOtherAvatar || null,
    [resolvedOtherAvatar, routeOtherAvatar]
  );
  const headerInitial = useMemo(
    () => (String(headerTitle || "M").trim()?.[0] || "M").toUpperCase(),
    [headerTitle]
  );

  useEffect(() => {
    setResolvedOtherName(null);
    setResolvedOtherAvatar(null);
  }, [chatIdFromRoute, jobId, ownerId, providerId, otherName, otherAvatar]);

  useEffect(() => {
    return () => {
      if (bypassWarningTimer.current) {
        clearTimeout(bypassWarningTimer.current);
        bypassWarningTimer.current = null;
      }
    };
  }, []);

  useEffect(() => {
    navigation.setOptions({
      title: headerTitle,
      headerTitle: () => (
        <View style={styles.headerTitleWrap}>
          <ProfileAvatar
            value={headerAvatar}
            name={headerTitle}
            placeholderText={headerInitial}
            containerStyle={styles.headerAvatar}
            imageStyle={styles.headerAvatarImage}
            textStyle={styles.headerAvatarText}
          />
          <Text style={styles.headerTitleText} numberOfLines={1}>
            {headerTitle}
          </Text>
        </View>
      ),
    });
  }, [headerTitle, headerAvatar, headerInitial, navigation]);

  // Min egen profil bruges til avatar ved egne beskeder.
  useEffect(() => {
    if (!myId) {
      setMyProfileName(null);
      setMyProfileAvatar(null);
      return;
    }

    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", myId)
          .maybeSingle();

        if (!alive || error) return;

        const meName = normalizeName(data?.full_name, { allowGeneric: true });
        const meAvatar = normalizeAvatarValue(pickAvatar(data));

        setMyProfileName(meName || null);
        setMyProfileAvatar(meAvatar || null);
      } catch {
        // non-fatal: fallback initial bruges i UI
      }
    })();

    return () => {
      alive = false;
    };
  }, [myId]);

  // auth
  useEffect(() => {
    let alive = true;

    const load = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!alive) return;
      if (error) {
        console.warn("[ChatScreen] getUser error:", error.message);
        setMyId(null);
        return;
      }
      setMyId(data?.user?.id ?? null);
    };

    load();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      setMyId(session?.user?.id ?? null);
    });

    return () => {
      alive = false;
      sub?.subscription?.unsubscribe?.();
    };
  }, []);

  // init chat + listen
  useEffect(() => {
    if (!myId) return;

    let unsub = null;
    let cancelled = false;

    async function boot() {
      try {
        setPending(true);

        let id = chatIdFromRoute || null;

        if (!id) {
          if (!jobId || !ownerId || !providerId) {
            throw new Error("Mangler chatId eller (jobId, ownerId, providerId).");
          }
          id = await startConversation(jobId, ownerId, providerId);
        }

        if (cancelled) return;

        setChatId(id);

        unsub = listenMessages(
          id,
          (rows) => {
            setMessages(Array.isArray(rows) ? rows : []);
            setPending(false);
            setTimeout(() => {
              try {
                flatRef.current?.scrollToEnd?.({ animated: true });
              } catch {}
            }, 60);
          },
          (err) => {
            console.warn("[ChatScreen] listenMessages error:", err?.message || err);
            setPending(false);
          }
        );
      } catch (e) {
        console.warn("[ChatScreen] init error:", e?.message || e);
        setPending(false);
      }
    }

    boot();

    return () => {
      cancelled = true;
      if (typeof unsub === "function") unsub();
    };
  }, [myId, chatIdFromRoute, jobId, ownerId, providerId]);

  // Find modpartens rigtige navn til header, også når vi kun har chatId fra notifikationer.
  useEffect(() => {
    if (!myId || !chatId) return;

    let alive = true;

    const loadOtherName = async () => {
      try {
        const convs = await fetchConversationsForUser(myId);
        if (!alive) return;

        const current = (convs || []).find((c) => String(c?.id) === String(chatId));
        const nameFromList = normalizeName(current?.otherName);
        const avatarFromList = normalizeAvatarValue(current?.otherAvatar || current?.other_avatar);
        if (nameFromList) {
          setResolvedOtherName(nameFromList);
        }
        if (avatarFromList) setResolvedOtherAvatar(avatarFromList);
        if (nameFromList && avatarFromList) return;

        // Fallback når samtalen ikke er i listen endnu.
        const myIdStr = String(myId);
        const otherId =
          ownerId && providerId
            ? myIdStr === String(ownerId)
              ? providerId
              : ownerId
            : null;

        if (!otherId) return;

        const [
          { data: prof, error: profErr },
          { data: prov, error: provErr },
          { data: own, error: ownErr },
        ] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", otherId).maybeSingle(),
          supabase.from("providers").select("*").eq("profile_id", otherId).maybeSingle(),
          supabase.from("owners").select("*").eq("profile_id", otherId).maybeSingle(),
        ]);

        if (!alive || (profErr && provErr && ownErr)) return;

        const fallbackName = normalizeName(
          prof?.full_name || own?.org_name || prov?.company_name || null
        );
        const fallbackAvatar = normalizeAvatarValue(
          pickAvatar(prov) || pickAvatar(own) || pickAvatar(prof)
        );
        if (fallbackName) setResolvedOtherName(fallbackName);
        if (fallbackAvatar) setResolvedOtherAvatar(fallbackAvatar);
      } catch (e) {
        console.warn("[ChatScreen] kunne ikke hente chat-navn:", e?.message || e);
      }
    };

    loadOtherName();

    return () => {
      alive = false;
    };
  }, [myId, chatId, ownerId, providerId]);

  // mark notifications read
  useEffect(() => {
    if (!myId || !chatId) return;

    supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", myId)
      .eq("type", "chat_message")
      .is("read_at", null)
      .eq("data->>conversation_id", chatId);
  }, [myId, chatId]);

  /* -----------------------------
     Attachments: add/remove
  ------------------------------ */
  const addAssets = useCallback((assets) => {
    const incoming = normalizePickedAssets(assets);
    if (!incoming.length) return;

    setMediaAssets((prev) => {
      const merged = [...prev];
      for (const a of incoming) {
        if (merged.some((m) => m.uri === a.uri)) continue;
        merged.push(a);
        if (merged.length >= MAX_CHAT_MEDIA) break;
      }
      return merged;
    });
  }, []);

  const removeAsset = useCallback((uri) => {
    setMediaAssets((prev) => prev.filter((m) => m.uri !== uri));
  }, []);

  const clearAllAttachments = useCallback(() => setMediaAssets([]), []);

  /* -----------------------------
     Picker actions
  ------------------------------ */
  const pickMediaFromLibrary = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til dine billeder/videoer", { type: "warning" });
      return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        allowsMultipleSelection: true,
        selectionLimit: MAX_CHAT_MEDIA,
        quality: 0.75,
        base64: false,
        allowsEditing: false,
      });

      if (!result.canceled) addAssets(result.assets || []);
    } catch {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        quality: 0.75,
        base64: false,
        allowsEditing: false,
      });

      if (!result.canceled) addAssets(result.assets || []);
    }
  }, [addAssets]);

  const takePhoto = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til kameraet", { type: "warning" });
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.75,
      base64: false,
    });

    if (!result.canceled) addAssets(result.assets || []);
  }, [addAssets]);

  const takeVideo = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til kameraet", { type: "warning" });
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      base64: false,
      videoMaxDuration: 30,
    });

    if (!result.canceled) addAssets(result.assets || []);
  }, [addAssets]);

  const openAttachMenu = useCallback(() => {
    if (!myId || !chatId || uploading || sending) return;

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Annuller", "Vælg fra galleri", "Tag billede", "Tag video"],
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) pickMediaFromLibrary();
          if (buttonIndex === 2) takePhoto();
          if (buttonIndex === 3) takeVideo();
        }
      );
    } else {
      DinghyAlert.custom({
        title: "Vedhæft",
        message: "Vælg hvad du vil tilføje",
        actions: [
          { label: "Annuller", style: "cancel", onPress: () => {} },
          { label: "Vælg fra galleri", onPress: pickMediaFromLibrary },
          { label: "Tag billede", onPress: takePhoto },
          { label: "Tag video", onPress: takeVideo },
        ],
      });
    }
  }, [myId, chatId, uploading, sending, pickMediaFromLibrary, takePhoto, takeVideo]);

  /* -----------------------------
     Signed URL prefetch
  ------------------------------ */
  const pathsInMessages = useMemo(() => {
    const paths = [];
    for (const m of messages) {
      const payload = extractMessagePayload(m);
      for (const it of payload.media || []) {
        if (it?.path) paths.push(String(it.path));
      }
    }
    return Array.from(new Set(paths));
  }, [messages]);

  useEffect(() => {
    let alive = true;

    (async () => {
      const missing = pathsInMessages.filter((p) => !urlByPath[p]);
      if (!missing.length) return;

      const results = await Promise.all(missing.map((p) => signedUrlForPath(p)));
      if (!alive) return;

      const patch = {};
      missing.forEach((p, i) => {
        if (results[i]) patch[p] = results[i];
      });

      if (Object.keys(patch).length) {
        setUrlByPath((prev) => ({ ...prev, ...patch }));
      }
    })();

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathsInMessages.join("|")]);

  /* -----------------------------
     Open fullscreen viewers
  ------------------------------ */
  const onOpenMedia = useCallback(
    ({ index, item, resolved }) => {
      if (!item?.uri) return;

      if (item.type === "video") {
        navigation.navigate("RequestVideoViewer", {
          uri: item.uri,
          title: "Video",
        });
        return;
      }

      const images = (resolved || [])
        .filter((x) => x?.type === "image" && x?.uri)
        .map((x) => ({ uri: x.uri }));

      if (!images.length) return;

      const startIndex = (resolved || [])
        .slice(0, index)
        .filter((x) => x?.type === "image" && x?.uri).length;

      navigation.navigate("RequestMediaViewer", {
        images,
        startIndex,
      });
    },
    [navigation]
  );

  /* -----------------------------
     Send message
  ------------------------------ */
  const onSend = useCallback(async () => {
    Keyboard.dismiss();

    if (!myId) {
      DinghyAlert.show("Ikke logget ind", "Log ind for at sende beskeder.", { type: "info" });
      return;
    }
    if (!chatId) {
      DinghyAlert.show("Samtale ikke klar", "Prøv igen om et øjeblik…", { type: "info" });
      return;
    }

    const trimmed = text.trim();
    const hasMedia = mediaAssets.length > 0;

    if ((!trimmed && !hasMedia) || sending || uploading) return;

    try {
      setSending(true);
      setText("");

      let uploaded = [];

      if (hasMedia) {
        setUploading(true);
        for (const a of mediaAssets.slice(0, MAX_CHAT_MEDIA)) {
          const up = await uploadChatMediaToSupabase(a, myId, chatId);
          if (up?.path) uploaded.push(up);
        }
        clearAllAttachments();
      }

      const payload = { text: trimmed || "", media: uploaded };
      const firstImagePath = uploaded.find((x) => x.type === "image")?.path ?? null;
      if (firstImagePath) payload.image_path = firstImagePath;

      if (trimmed && containsBypassKeyword(trimmed)) {
        if (bypassWarningTimer.current) clearTimeout(bypassWarningTimer.current);
        setShowBypassWarning(true);
        bypassWarningTimer.current = setTimeout(() => {
          bypassWarningTimer.current = null;
          setShowBypassWarning(false);
        }, 10000);
      }

      await sendMessage(chatId, myId, JSON.stringify(payload));
    } catch (e) {
      console.warn("[ChatScreen] send error:", e?.message || e);
      if (e?.status === 429) {
        setToast({
          visible: true,
          type: "warning",
          message: "Du sender for mange beskeder — vent et øjeblik",
        });
        return;
      }
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke sende besked.", { type: "danger" });
    } finally {
      setUploading(false);
      setSending(false);
    }
  }, [chatId, myId, text, sending, uploading, mediaAssets, clearAllAttachments]);

  /* -----------------------------
     Render message
  ------------------------------ */
  const renderItem = ({ item }) => {
    const mine = item.senderId === myId;

    const payload = extractMessagePayload(item);
    const textValue = payload.text || "";
    const media = Array.isArray(payload.media) ? payload.media : [];

    const mediaResolved = media
      .map((m) => {
        const uri = m?.path ? urlByPath[m.path] : null;
        if (!uri) return null;
        return { id: m.path, uri, type: m.type || inferTypeFromPath(m.path) };
      })
      .filter(Boolean);

    const hasMediaButNotReady = media.length > 0 && mediaResolved.length === 0;
    const senderName = mine ? myProfileName || "Mig" : headerTitle || "Modpart";
    const senderAvatar = mine ? myProfileAvatar : headerAvatar;
    const senderInitial = (String(senderName || "M").trim()?.[0] || "M").toUpperCase();

    return (
      <View style={[styles.msgRow, mine ? styles.msgRowMine : styles.msgRowTheirs]}>
        <View style={styles.msgRowInner}>
          {!mine ? (
            <ProfileAvatar
              value={senderAvatar}
              name={senderName}
              placeholderText={senderInitial}
              containerStyle={[styles.msgAvatar, styles.msgAvatarLeft]}
              imageStyle={styles.msgAvatarImage}
              textStyle={styles.msgAvatarText}
            />
          ) : null}

        <View
          style={[
            styles.bubble,
            mine ? styles.bubbleMine : styles.bubbleTheirs,
            mine ? styles.bubbleCornerMine : styles.bubbleCornerTheirs,
          ]}
        >
          {mediaResolved.length ? (
            <ChatMessageMediaCarousel mediaResolved={mediaResolved} onPressMedia={onOpenMedia} />
          ) : hasMediaButNotReady ? (
            <View style={styles.msgMediaLoading}>
              <ActivityIndicator />
              <Text style={styles.msgMediaLoadingText}>Indlæser…</Text>
            </View>
          ) : null}

          {textValue ? (
            <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{textValue}</Text>
          ) : null}

          <Text style={[styles.time, mine && styles.timeMine]}>{timeLabel(item.createdAt)}</Text>
        </View>

          {mine ? (
            <ProfileAvatar
              value={senderAvatar}
              name={senderName}
              placeholderText={senderInitial}
              containerStyle={[styles.msgAvatar, styles.msgAvatarRight]}
              imageStyle={styles.msgAvatarImage}
              textStyle={styles.msgAvatarText}
            />
          ) : null}
        </View>
      </View>
    );
  };

  const disabledSend =
    (!text.trim() && mediaAssets.length === 0) || !myId || sending || uploading || !chatId;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ToastBanner
        visible={toast.visible}
        type={toast.type}
        message={toast.message}
        onHide={() => setToast((prev) => ({ ...prev, visible: false }))}
      />
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 0}
      >
        <View style={styles.flex1}>
          {pending ? (
            <View style={styles.center}>
              <ActivityIndicator />
              <Text style={styles.centerText}>Henter beskeder…</Text>
            </View>
          ) : (
            <FlatList
              ref={flatRef}
              data={messages}
              keyExtractor={(it) => String(it.id)}
              renderItem={renderItem}
              contentContainerStyle={[
                styles.listContent,
                { paddingBottom: (insets.bottom || 0) + 140 },
              ]}
              keyboardShouldPersistTaps="handled"
              onScrollBeginDrag={Keyboard.dismiss}
              onContentSizeChange={() => {
                try {
                  flatRef.current?.scrollToEnd?.({ animated: true });
                } catch {}
              }}
            />
          )}
        </View>

        {/* Attachments preview */}
        {mediaAssets.length > 0 ? (
          <View style={styles.attachWrap}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.attachRow}>
              {mediaAssets.map((m, idx) => (
                <View key={m.uri} style={styles.attachCard}>
                  {m.type === "image" ? (
                    <Image source={{ uri: m.uri }} style={styles.attachThumb} />
                  ) : (
                    <View style={styles.attachThumbVideo}>
                      <Ionicons name="videocam" size={18} color={styles._text.color} />
                      <Text style={styles.attachVideoLabel}>VIDEO</Text>
                    </View>
                  )}

                  <View style={styles.attachMeta}>
                    <Text style={styles.attachTitle} numberOfLines={1}>
                      {m.type === "video" ? "Video" : "Billede"} {idx + 1}
                    </Text>
                    <Text style={styles.attachSub} numberOfLines={1}>
                      {uploading ? "Uploader…" : "Klar til at sende"}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => removeAsset(m.uri)}
                    style={styles.attachRemove}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="close" size={16} color={styles._text.color} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Bypass advarsel */}
        {showBypassWarning && (
          <View style={bypassStyles.banner}>
            <Ionicons name="warning-outline" size={18} color="#F59E0B" style={bypassStyles.icon} />
            <Text style={bypassStyles.text}>
              Vi har registreret at du muligvis forsøger at betale eller kommunikere uden om Dinghy.
              Dette er imod vores vilkår og fjerner din beskyttelse som køber/sælger.
            </Text>
            <TouchableOpacity
              onPress={() => {
                if (bypassWarningTimer.current) {
                  clearTimeout(bypassWarningTimer.current);
                  bypassWarningTimer.current = null;
                }
                setShowBypassWarning(false);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={16} color="#92400E" />
            </TouchableOpacity>
          </View>
        )}

        {/* Composer */}
        <View style={[styles.composer, { paddingBottom: (insets.bottom || 0) + 10 }]}>
          <TouchableOpacity
            onPress={openAttachMenu}
            disabled={!myId || !chatId || uploading || sending}
            style={[
              styles.iconBtn,
              (!myId || !chatId || uploading || sending) && styles.iconBtnDisabled,
            ]}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={20} style={styles.iconBtnIcon} />
          </TouchableOpacity>

          <TextInput
            style={styles.input}
            placeholder="Skriv en besked…"
            value={text}
            onChangeText={setText}
            multiline
            placeholderTextColor="rgba(15, 23, 42, 0.45)"
          />

          <TouchableOpacity
            onPress={onSend}
            disabled={disabledSend}
            style={[styles.sendBtn, disabledSend && styles.sendBtnDisabled]}
            activeOpacity={0.85}
          >
            <Ionicons name="send" size={18} style={styles.sendIcon} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
