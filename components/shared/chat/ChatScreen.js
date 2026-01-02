// /components/shared/ChatScreen.js
import React, { useEffect, useRef, useState, useCallback } from "react";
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import { supabase } from "../../../supabase";
import { listenMessages, sendMessage, startConversation } from "../../../services/chatService";
import styles from "../../../styles/shared/chat/chatScreenStyles";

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
    if (!trimmed || sending) return;

    try {
      setSending(true);
      setText("");
      await sendMessage(chatId, myId, trimmed);
    } catch (e) {
      console.warn("[ChatScreen] send error:", e?.message || e);
      Alert.alert("Fejl", e?.message || "Kunne ikke sende besked.");
    } finally {
      setSending(false);
    }
  }, [chatId, myId, text, sending]);

  const renderItem = ({ item }) => {
    const mine = item.senderId === myId;
    return (
      <View style={[styles.msgRow, mine ? styles.msgRowMine : styles.msgRowTheirs]}>
        <View
          style={[
            styles.bubble,
            mine ? styles.bubbleMine : styles.bubbleTheirs,
            mine ? styles.bubbleCornerMine : styles.bubbleCornerTheirs,
          ]}
        >
          <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{item.text}</Text>
          <Text style={[styles.time, mine && styles.timeMine]}>{timeLabel(item.createdAt)}</Text>
        </View>
      </View>
    );
  };

  const disabledSend = !text.trim() || !myId || sending || !chatId;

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

        <View style={styles.composer}>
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
            <Text style={styles.sendBtnText}>{sending ? "..." : "Send"}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
