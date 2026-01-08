// /components/shared/ChatScreen.js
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
  Alert,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
 
import { supabase } from "../../../supabase";
import { listenMessages, sendMessage, startConversation } from "../../../services/chatService";
import styles from "../../../styles/shared/chat/chatScreenStyles";
 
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
 
/**
* Extract payload from stored message.
* Supports:
* - item.text as normal string (old)
* - item.text as JSON string: {"text":"...","image_path":"..."}
* - item.text as object: { text:"...", image_path:"..." } (buggy historic)
*/
function extractMessagePayload(item) {
  const raw = item?.text;
 
  // Case: object
  if (raw && typeof raw === "object") {
    return {
      text: typeof raw.text === "string" ? raw.text : "",
      image_path: typeof raw.image_path === "string" ? raw.image_path : null,
    };
  }
 
  // Case: string
  if (typeof raw === "string") {
    const s = raw.trim();
    if (s.startsWith("{") && s.endsWith("}")) {
      try {
        const parsed = JSON.parse(s);
        if (parsed && typeof parsed === "object") {
          return {
            text: typeof parsed.text === "string" ? parsed.text : "",
            image_path: typeof parsed.image_path === "string" ? parsed.image_path : null,
          };
        }
      } catch {}
    }
    return { text: raw, image_path: null };
  }
 
  return { text: "", image_path: null };
}
 
/* -----------------------------
   Upload helpers (RN-safe)
------------------------------ */
const CHAT_BUCKET = "requests"; // bruger jeres eksisterende bucket
 
function guessExtFromUri(uri) {
  const clean = String(uri || "").split("?")[0];
  const ext = (clean.split(".").pop() || "").toLowerCase();
  if (!ext || ext.includes("/")) return "jpg";
  if (ext === "jpeg") return "jpg";
  return ext;
}
 
function contentTypeFromExt(ext) {
  const e = (ext || "").toLowerCase();
  if (e === "jpg" || e === "jpeg") return "image/jpeg";
  if (e === "png") return "image/png";
  if (e === "webp") return "image/webp";
  if (e === "heic") return "image/heic";
  return "image/jpeg";
}
 
async function uploadChatImageToSupabase(imageAsset, myId, chatId) {
  if (!imageAsset?.uri) return null;
  if (!myId) throw new Error("Mangler myId til upload.");
  if (!chatId) throw new Error("Mangler chatId til upload.");
 
  const ext = guessExtFromUri(imageAsset.uri);
  const contentType = contentTypeFromExt(ext);
 
  // Path starter med myId (matcher typisk policy der tjekker folder = auth.uid())
  const filePath = `${myId}/chats/${chatId}/${Date.now()}.${ext}`;
 
  const resp = await fetch(imageAsset.uri);
  const arrayBuffer = await resp.arrayBuffer();
 
  const { error } = await supabase.storage.from(CHAT_BUCKET).upload(filePath, arrayBuffer, {
    contentType,
    upsert: false,
    cacheControl: "3600",
  });
 
  if (error) throw error;
  return filePath;
}
 
async function signedUrlForPath(path) {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(CHAT_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) return null;
  return data?.signedUrl ?? null;
}
 
export default function ChatScreen() {
  const route = useRoute();
  const navigation = useNavigation();
 
  const { chatId: chatIdFromRoute, jobId, ownerId, providerId, otherName } =
    route.params || {};
 
  const [myId, setMyId] = useState(null);
 
  const [chatId, setChatId] = useState(chatIdFromRoute || null);
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(true);
 
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
 
  // attachment
  const [imageAsset, setImageAsset] = useState(null); // { uri }
  const [uploading, setUploading] = useState(false);
 
  // signed-url cache
  const [imageUrlByPath, setImageUrlByPath] = useState({});
 
  const flatRef = useRef(null);
 
  useEffect(() => {
    if (otherName) navigation.setOptions({ title: otherName });
  }, [otherName, navigation]);
 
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
            }, 50);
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
 
  // collect image paths from message payloads
  const imagePathsInMessages = useMemo(() => {
    const paths = [];
    for (const m of messages) {
      const payload = extractMessagePayload(m);
      const p = payload?.image_path || null;
      if (p && typeof p === "string") paths.push(p);
    }
    return Array.from(new Set(paths));
  }, [messages]);
 
  // prefetch signed urls
  useEffect(() => {
    let alive = true;
 
    (async () => {
      const missing = imagePathsInMessages.filter((p) => !imageUrlByPath[p]);
      if (!missing.length) return;
 
      for (const p of missing) {
        const url = await signedUrlForPath(p);
        if (!alive) return;
        if (url) {
          setImageUrlByPath((prev) => ({ ...prev, [p]: url }));
        }
      }
    })();
 
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagePathsInMessages.join("|")]);
 
  const pickImage = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.75,
      base64: false,
    });
 
    if (!result.canceled) {
      const a = result.assets?.[0];
      setImageAsset(a ? { uri: a.uri } : null);
    }
  }, []);
 
  const clearAttachment = useCallback(() => {
    setImageAsset(null);
  }, []);
 
  const onSend = useCallback(async () => {
    if (!myId) {
      Alert.alert("Ikke logget ind", "Log ind for at sende beskeder.");
      return;
    }
    if (!chatId) {
      Alert.alert("Samtale ikke klar", "Prøv igen om et øjeblik…");
      return;
    }
 
    const trimmed = text.trim();
    const hasImage = !!imageAsset?.uri;
 
    if ((!trimmed && !hasImage) || sending || uploading) return;
 
    try {
      setSending(true);
      setText("");
 
      let imagePath = null;
 
      if (hasImage) {
        setUploading(true);
        imagePath = await uploadChatImageToSupabase(imageAsset, myId, chatId);
        setImageAsset(null);
      }
 
      // IMPORTANT: sendMessage forventer sandsynligvis en string -> vi sender JSON string
      const payload = {
        text: trimmed || "",
        image_path: imagePath || null,
      };
 
      await sendMessage(chatId, myId, JSON.stringify(payload));
    } catch (e) {
      console.warn("[ChatScreen] send error:", e?.message || e);
      Alert.alert("Fejl", e?.message || "Kunne ikke sende besked.");
    } finally {
      setUploading(false);
      setSending(false);
    }
  }, [chatId, myId, text, sending, uploading, imageAsset]);
 
  const renderItem = ({ item }) => {
    const mine = item.senderId === myId;
 
    const payload = extractMessagePayload(item);
    const textValue = payload.text || "";
    const path = payload.image_path || null;
 
    const signed = path ? imageUrlByPath[path] : null;
 
    return (
      <View style={[styles.msgRow, mine ? styles.msgRowMine : styles.msgRowTheirs]}>
        <View
          style={[
            styles.bubble,
            mine ? styles.bubbleMine : styles.bubbleTheirs,
            mine ? styles.bubbleCornerMine : styles.bubbleCornerTheirs,
          ]}
        >
          {signed ? (
            <Image
              source={{ uri: signed }}
              style={{
                width: 220,
                height: 220,
                borderRadius: 12,
                marginBottom: textValue ? 8 : 4,
              }}
              resizeMode="cover"
            />
          ) : null}
 
          {textValue ? (
            <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{textValue}</Text>
          ) : null}
 
          <Text style={[styles.time, mine && styles.timeMine]}>{timeLabel(item.createdAt)}</Text>
        </View>
      </View>
    );
  };
 
  const disabledSend =
    (!text.trim() && !imageAsset?.uri) || !myId || sending || uploading || !chatId;
 
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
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
              contentContainerStyle={styles.listContent}
              onContentSizeChange={() => {
                try {
                  flatRef.current?.scrollToEnd?.({ animated: true });
                } catch {}
              }}
            />
          )}
        </View>
 
        {/* Attachment preview */}
        {imageAsset?.uri ? (
          <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Image
                source={{ uri: imageAsset.uri }}
                style={{ width: 54, height: 54, borderRadius: 10 }}
              />
              <TouchableOpacity onPress={clearAttachment}>
                <Text style={{ fontWeight: "600" }}>Fjern billede</Text>
              </TouchableOpacity>
              {uploading ? <Text>Uploader…</Text> : null}
            </View>
          </View>
        ) : null}
 
        <View style={styles.composer}>
          <TouchableOpacity
            onPress={pickImage}
            disabled={!myId || !chatId || uploading || sending}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 10,
              opacity: !myId || !chatId || uploading || sending ? 0.5 : 1,
            }}
          >
            <Text style={{ fontSize: 18 }}>＋</Text>
          </TouchableOpacity>
 
          <TextInput
            style={styles.input}
            placeholder="Skriv en besked…"
            value={text}
            onChangeText={setText}
            multiline
          />
 
          <TouchableOpacity
            onPress={onSend}
            disabled={disabledSend}
            style={[styles.sendBtn, disabledSend && styles.sendBtnDisabled]}
          >
            <Text style={styles.sendBtnText}>{uploading || sending ? "..." : "Send"}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}