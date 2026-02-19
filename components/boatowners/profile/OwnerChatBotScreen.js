// components/boatowners/OwnerChatBotScreen.js
import React, { useMemo, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import styles, { colors as chatColors } from "../../../styles/boatowners/profile/chatBotStyles";

const SYS_MSG = "Hej! Jeg er din Dinghy-hjælper. Hvad kan jeg hjælpe med?";

async function pickInvokeErrorMessage(err) {
  if (!err) return "Ukendt fejl";

  const status = err?.status ? `HTTP ${err.status}` : null;
  const name = err?.name ? String(err.name) : null;
  const msg = err?.message ? String(err.message) : String(err);

  // Supabase FunctionsHttpError kan have Response i `context`
  try {
    const ctx = err?.context;
    if (ctx && typeof ctx.text === "function") {
      const text = await ctx.text();
      if (text) return [status, name, msg].filter(Boolean).join(" • ") + `\n\n${text}`;
    }
  } catch {}

  return [status, name, msg].filter(Boolean).join(" • ");
}

export default function OwnerChatBotScreen() {
  const insets = useSafeAreaInsets();
  const listRef = useRef(null);

  const [threadId, setThreadId] = useState(null);
  const [messages, setMessages] = useState([{ id: "sys-1", role: "assistant", content: SYS_MSG }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const scrollToBottom = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd?.({ animated });
    });
  }, []);

  const startNewChat = useCallback(() => {
    if (loading) return;
    setThreadId(null);
    setMessages([{ id: "sys-1", role: "assistant", content: SYS_MSG }]);
    setInput("");
    Keyboard.dismiss();
    scrollToBottom(false);
  }, [loading, scrollToBottom]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    // verify_jwt=true => kræver session
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session) {
      setMessages((m) => [
        ...m,
        { id: "u-" + Date.now(), role: "user", content: text },
        { id: "err-" + Date.now(), role: "assistant", content: "Du skal være logget ind for at bruge chatten." },
      ]);
      setInput("");
      scrollToBottom();
      return;
    }

    setMessages((m) => [...m, { id: "u-" + Date.now(), role: "user", content: text }]);
    setInput("");
    setLoading(true);
    scrollToBottom();

    try {
      const { data, error } = await supabase.functions.invoke("chat", {
        body: {
          text,
          threadId, // null => server opretter ny thread
        },
      });

      if (error) throw error;

      if (data?.threadId && String(data.threadId) !== String(threadId || "")) {
        setThreadId(String(data.threadId));
      }

      const replyText = data?.reply?.content ?? data?.content ?? data?.message ?? "Ingen svar";

      setMessages((m) => [...m, { id: "ai-" + Date.now(), role: "assistant", content: String(replyText) }]);
    } catch (e) {
      const nice = await pickInvokeErrorMessage(e);
      console.warn("Chat invoke error:", e);
      setMessages((m) => [...m, { id: "err-" + Date.now(), role: "assistant", content: `Fejl ved chat.\n\n${nice}` }]);
    } finally {
      setLoading(false);
      scrollToBottom();
    }
  }, [input, loading, threadId, scrollToBottom]);

  const renderItem = useCallback(({ item }) => {
    const isUser = item.role === "user";
    return (
      <View style={[styles.bubbleBase, isUser ? styles.bubbleUser : styles.bubbleAssistant]}>
        <Text style={[styles.bubbleText, isUser ? styles.bubbleTextUser : null]}>{item.content}</Text>
      </View>
    );
  }, []);

  const keyExtractor = useCallback((it) => it.id, []);

  // ✅ Sørger for, at du kan scrolle “bagom” composer, så sidste besked aldrig bliver skjult
  const listPaddingBottom = useMemo(() => {
    const composerApprox = 62; // ca. min-højde
    return (insets.bottom || 0) + composerApprox + 18;
  }, [insets.bottom]);

  const composerBottom = useMemo(() => (insets.bottom || 0) + 10, [insets.bottom]);

  const canSend = !!input.trim() && !loading;

  return (
    <SafeAreaView style={styles.root} edges={["left", "right", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 0}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.dot} />
            <Text style={styles.headerTitle}>Chatbot</Text>
          </View>

          <Pressable
            onPress={startNewChat}
            disabled={loading}
            hitSlop={10}
            style={({ pressed }) => [
              styles.newChatBtn,
              pressed && !loading ? styles.pressed : null,
              loading ? styles.disabled : null,
            ]}
          >
            <Ionicons name="refresh" size={16} color={chatColors.primary} />
            <Text style={styles.newChatText}>Ny chat</Text>
          </Pressable>
        </View>

        {/* Messages (FlatList = scroll) */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          contentContainerStyle={[styles.listContent, { paddingBottom: listPaddingBottom }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scrollToBottom(true)}
        />

        {/* Composer */}
        <View style={[styles.composer, { bottom: composerBottom }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Skriv en besked…"
            placeholderTextColor={chatColors.placeholder}
            style={styles.input}
            multiline
            editable={!loading}
            onFocus={() => scrollToBottom(true)}
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={() => {
              // multiline: undgå at Enter laver newline ved “send”
              if (canSend) send();
            }}
          />

          <Pressable
            onPress={send}
            disabled={!canSend}
            hitSlop={10}
            style={({ pressed }) => [
              styles.sendBtn,
              !canSend ? styles.sendBtnDisabled : null,
              pressed && canSend ? styles.pressed : null,
            ]}
          >
            {loading ? (
              <ActivityIndicator />
            ) : (
              <Ionicons name="send" size={20} color={canSend ? chatColors.white : chatColors.muted} />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
