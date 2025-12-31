// components/boatowners/ChatBotScreen.js
import React, { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import styles, { colors as chatColors } from "../../../styles/boatowners/profile/chatBotStyles";

async function pickInvokeErrorMessage(err) {
  if (!err) return "Ukendt fejl";

  const status = err?.status ? `HTTP ${err.status}` : null;
  const name = err?.name ? String(err.name) : null;
  const msg = err?.message ? String(err.message) : String(err);

  // ✅ Supabase FunctionsHttpError har typisk en Response i `context`
  try {
    const ctx = err?.context;
    if (ctx && typeof ctx.text === "function") {
      const text = await ctx.text();
      if (text) return [status, name, msg].filter(Boolean).join(" • ") + `\n\n${text}`;
    }
  } catch {}

  return [status, name, msg].filter(Boolean).join(" • ");
}

export default function ChatBotScreen() {
  const [threadId, setThreadId] = useState(null);

  const [messages, setMessages] = useState([
    {
      id: "sys-1",
      role: "assistant",
      content: "Hej! Jeg er din HarborHub-hjælper. Hvad kan jeg hjælpe med?",
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const insets = useSafeAreaInsets();
  const listRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => listRef.current?.scrollToEnd?.({ animated: true }), 50);
  }, []);

  const startNewChat = useCallback(() => {
    if (loading) return;
    setThreadId(null);
    setMessages([
      {
        id: "sys-1",
        role: "assistant",
        content: "Hej! Jeg er din HarborHub-hjælper. Hvad kan jeg hjælpe med?",
      },
    ]);
    setInput("");
    scrollToBottom();
  }, [loading, scrollToBottom]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    // verify_jwt=true => kræver session
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session) {
      setMessages((m) => [
        ...m,
        { id: String(Date.now()), role: "user", content: text },
        {
          id: "err-" + Date.now(),
          role: "assistant",
          content: "Du skal være logget ind for at bruge chatten.",
        },
      ]);
      setInput("");
      scrollToBottom();
      return;
    }

    const userMsg = { id: String(Date.now()), role: "user", content: text };
    setMessages((m) => [...m, userMsg]);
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

      const replyText =
        data?.reply?.content ??
        data?.content ??
        data?.message ??
        "Ingen svar";

      setMessages((m) => [
        ...m,
        { id: "ai-" + Date.now(), role: "assistant", content: String(replyText) },
      ]);
    } catch (e) {
  const nice = await pickInvokeErrorMessage(e);
      console.warn("Chat invoke error:", e);

      setMessages((m) => [
        ...m,
        {
          id: "err-" + Date.now(),
          role: "assistant",
          content: `Fejl ved chat.\n\n${nice}`,
        },
      ]);
    } finally {
      setLoading(false);
      scrollToBottom();
    }
  }, [input, loading, threadId, scrollToBottom]);

  const renderItem = ({ item }) => {
    const isUser = item.role === "user";
    return (
      <View
        style={[
          styles.bubbleBase,
          isUser ? styles.bubbleUser : styles.bubbleAssistant,
        ]}
      >
        <Text style={[styles.bubbleText, isUser && styles.bubbleTextUser]}>
          {item.content}
        </Text>
      </View>
    );
  };

  const composerBottom = (insets.bottom || 0) + 12;
  const listPaddingBottom = (insets.bottom || 0) + 90;

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 0}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(it) => it.id}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: listPaddingBottom },
          ]}
          onContentSizeChange={scrollToBottom}
        />

        {/* Ny chat (diskret) */}
        <View style={{ position: "absolute", right: 14, top: 10 }}>
          <Pressable onPress={startNewChat} hitSlop={10} disabled={loading}>
            <Text style={{ color: chatColors.muted, fontSize: 12 }}>Ny chat</Text>
          </Pressable>
        </View>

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
          />
          {loading ? (
            <ActivityIndicator />
          ) : (
            <Pressable onPress={send} hitSlop={8}>
              <Ionicons name="send" size={22} color={chatColors.primary} />
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
