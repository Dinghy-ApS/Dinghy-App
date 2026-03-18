// components/boatowners/profile/OwnerChatBotScreen.js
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
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import styles, { colors as chatColors } from "../../../styles/boatowners/profile/chatBotStyles";

const SYS_MSG =
  "Hej! Jeg er din Dinghy-assistent.\n\nJeg har adgang til dine egne data og kan svare på spørgsmål om dine både, serviceopgaver, bud, servicehistorik og meget mere.";

const SUGGESTIONS = [
  "Hvilke både har jeg registreret?",
  "Hvad er status på mine aktive opgaver?",
  "Hvilke bud har jeg modtaget?",
  "Vis mig min servicehistorik",
  "Hvad har jeg brugt på service i alt?",
];

async function pickInvokeErrorMessage(err) {
  if (!err) return "Ukendt fejl";

  const status = err?.status ? `HTTP ${err.status}` : null;
  const name = err?.name ? String(err.name) : null;
  const msg = err?.message ? String(err.message) : String(err);

  try {
    const ctx = err?.context;
    if (ctx && typeof ctx.text === "function") {
      const text = await ctx.text();
      if (text) return [status, name, msg].filter(Boolean).join(" - ") + `\n\n${text}`;
    }
  } catch {}

  return [status, name, msg].filter(Boolean).join(" - ");
}

// Animated "typing" indicator bubble
function TypingBubble() {
  return (
    <View style={[styles.bubbleBase, styles.bubbleAssistant, styles.typingBubble]}>
      <View style={styles.typingRow}>
        <ActivityIndicator size="small" color={chatColors.primary} />
        <Text style={styles.typingText}>Henter data…</Text>
      </View>
    </View>
  );
}

export default function OwnerChatBotScreen() {
  const insets = useSafeAreaInsets();
  const listRef = useRef(null);

  const [threadId, setThreadId] = useState(null);
  const [messages, setMessages] = useState([{ id: "sys-1", role: "assistant", content: SYS_MSG }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(true);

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
    setShowSuggestions(true);
    Keyboard.dismiss();
    scrollToBottom(false);
  }, [loading, scrollToBottom]);

  const doSend = useCallback(async (text) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session) {
      setMessages((m) => [
        ...m,
        { id: "u-" + Date.now(), role: "user", content: trimmed },
        { id: "err-" + Date.now(), role: "assistant", content: "Du skal vaere logget ind for at bruge chatten." },
      ]);
      setInput("");
      scrollToBottom();
      return;
    }

    setShowSuggestions(false);
    setMessages((m) => [...m, { id: "u-" + Date.now(), role: "user", content: trimmed }]);
    setInput("");
    setLoading(true);
    scrollToBottom();

    try {
      const { data, error } = await supabase.functions.invoke("chat", {
        body: { text: trimmed, threadId },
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
      setMessages((m) => [
        ...m,
        { id: "err-" + Date.now(), role: "assistant", content: `Beklager, der opstod en fejl.\n\n${nice}` },
      ]);
    } finally {
      setLoading(false);
      scrollToBottom();
    }
  }, [loading, threadId, scrollToBottom]);

  const send = useCallback(() => doSend(input), [doSend, input]);

  const sendSuggestion = useCallback((text) => {
    doSend(text);
  }, [doSend]);

  const renderItem = useCallback(({ item }) => {
    const isUser = item.role === "user";
    return (
      <View style={[styles.bubbleBase, isUser ? styles.bubbleUser : styles.bubbleAssistant]}>
        <Text style={[styles.bubbleText, isUser ? styles.bubbleTextUser : null]}>
          {item.content}
        </Text>
      </View>
    );
  }, []);

  const keyExtractor = useCallback((it) => it.id, []);

  const listPaddingBottom = useMemo(() => {
    const composerApprox = 62;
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
            <View>
              <Text style={styles.headerTitle}>Dinghy-assistent</Text>
              <Text style={styles.headerSub}>Adgang til dine egne data</Text>
            </View>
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

        {/* Messages */}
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
          ListFooterComponent={
            loading ? <TypingBubble /> : null
          }
          ListFooterComponentStyle={{ paddingBottom: 4 }}
        />

        {/* Suggestion chips — only shown on fresh chat before first user message */}
        {showSuggestions && !loading && (
          <View style={[styles.suggestionsWrap, { bottom: composerBottom + 72 }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.suggestionsContent}
              keyboardShouldPersistTaps="handled"
            >
              {SUGGESTIONS.map((s) => (
                <TouchableOpacity
                  key={s}
                  style={styles.suggestionChip}
                  onPress={() => sendSuggestion(s)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.suggestionChipText}>{s}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Composer */}
        <View style={[styles.composer, { bottom: composerBottom }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Stil et sporgsmål om dine data…"
            placeholderTextColor={chatColors.placeholder}
            style={styles.input}
            multiline
            editable={!loading}
            onFocus={() => scrollToBottom(true)}
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={() => {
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
              <ActivityIndicator color="#fff" />
            ) : (
              <Ionicons name="send" size={20} color={canSend ? chatColors.white : chatColors.muted} />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
