// /components/mechanics/ProviderMessagesHomeScreen.js
import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { supabase } from "../../../supabase";
import { fetchConversationsForUser } from "../../../services/chatService";
import styles from "../../../styles/mechanics/chat/providerMessagesHomeStyles";

function shortTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (isNaN(d)) return "";
  return new Intl.DateTimeFormat("da-DK", { hour: "2-digit", minute: "2-digit" }).format(d);
}

function shortDate(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (isNaN(d)) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  return sameDay
    ? shortTime(ts)
    : new Intl.DateTimeFormat("da-DK", { day: "2-digit", month: "2-digit" }).format(d);
}

export default function ProviderMessagesHomeScreen() {
  const navigation = useNavigation();

  const [sessionReady, setSessionReady] = useState(false);
  const [myId, setMyId] = useState(null);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Sæt kun stack-header titel (så vi undgår “Beskeder” 2 gange)
  useEffect(() => {
    navigation.setOptions?.({ title: "Beskeder" });
  }, [navigation]);

  // Auth bootstrap
  useEffect(() => {
    let alive = true;

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      setMyId(data?.session?.user?.id ?? null);
      setSessionReady(true);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      setMyId(session?.user?.id ?? null);
      setSessionReady(true);
    });

    return () => {
      alive = false;
      sub?.subscription?.unsubscribe?.();
    };
  }, []);

  const fetchOnce = useCallback(async () => {
    if (!sessionReady) return;

    if (!myId) {
      setRows([]);
      setLoading(false);
      return;
    }

    try {
      const list = await fetchConversationsForUser(myId);
      setRows(Array.isArray(list) ? list : []);
    } catch (e) {
      console.warn("[ProviderMessagesHome] fetch error:", e?.message || e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [sessionReady, myId]);

  // Fetch on mount + when screen gains focus (så den altid er frisk)
  useEffect(() => {
    setLoading(true);
    fetchOnce();
  }, [fetchOnce]);

  useFocusEffect(
    useCallback(() => {
      fetchOnce();
    }, [fetchOnce])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchOnce();
    setRefreshing(false);
  }, [fetchOnce]);

  const openChat = (conv) => {
    navigation.navigate("Chat", {
      chatId: conv.id,
      jobId: conv.jobId,
    });
  };

  const renderItem = ({ item }) => {
    const title = item.serviceName || "Samtale";
    const subtitle = item.lastMessage?.trim() ? item.lastMessage : "Ingen beskeder endnu";
    const time = item.lastMessageAt ? shortDate(item.lastMessageAt) : "";

    const initial = (title?.trim()?.[0] || "•").toUpperCase();

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => openChat(item)}
        activeOpacity={0.85}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>

        <View style={styles.cardBody}>
          <View style={styles.rowTop}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.time}>{time}</Text>
          </View>

          <Text style={styles.cardSub} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.helper}>Henter samtaler…</Text>
        </View>
      ) : rows.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Ingen samtaler endnu</Text>
          <Text style={styles.emptySub}>
            Åbn en chat fra en opgave for at starte en samtale.
          </Text>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(it) => String(it.id)}
          renderItem={renderItem}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.listContent}
        />
      )}
    </SafeAreaView>
  );
}
