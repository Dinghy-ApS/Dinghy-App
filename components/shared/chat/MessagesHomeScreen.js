// components/shared/chat/MessagesHomeScreen.js
import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import { fetchConversationsForUser } from "../../../services/chatService";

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

function extractPreview(raw) {
  if (!raw) return "";

  // String -> måske JSON -> parse
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return "";
    if (s === "[object Object]") return "Ny besked";

    // JSON-ish?
    if (
      (s.startsWith("{") && s.endsWith("}")) ||
      (s.startsWith("[") && s.endsWith("]"))
    ) {
      try {
        const obj = JSON.parse(s);
        return extractPreview(obj);
      } catch {
        // fallthrough
      }
    }
    return s;
  }

  // Object payload
  if (typeof raw === "object") {
    const text = String(raw?.text ?? raw?.message ?? raw?.body ?? "").trim();
    const image =
      raw?.image_path ?? raw?.imagePath ?? raw?.image_url ?? raw?.imageUrl ?? null;
    const file = raw?.file_path ?? raw?.filePath ?? raw?.attachment ?? raw?.file ?? null;

    if (image) return text ? `📷 ${text}` : "📷 Billede";
    if (file) return text ? `📎 ${text}` : "📎 Vedhæftning";
    if (text) return text;

    if (raw?.type === "image") return "📷 Billede";
    return "Ny besked";
  }

  return String(raw);
}

function toMs(v) {
  try {
    if (!v) return 0;
    const t = new Date(v).getTime();
    return Number.isFinite(t) ? t : 0;
  } catch {
    return 0;
  }
}

function getUnreadInfo(conv, myId) {
  const unreadCount =
    Number(conv?.unreadCount ?? conv?.unread_count ?? conv?.unread ?? 0) || 0;

  if (unreadCount > 0) return { isUnread: true, unreadCount };

  // fallback: lastReadAt < lastMessageAt (hvis I har de felter)
  const lastReadAt = conv?.lastReadAt ?? conv?.last_read_at ?? null;
  const lastMessageAt = conv?.lastMessageAt ?? conv?.last_message_at ?? null;

  if (lastReadAt && lastMessageAt) {
    const isUnread = toMs(lastMessageAt) > toMs(lastReadAt);
    return { isUnread, unreadCount: isUnread ? 1 : 0 };
  }

  return { isUnread: false, unreadCount: 0 };
}

function otherLabelFromConv(conv) {
  return (
    conv?.otherName ||
    conv?.other_name ||
    (conv?.otherRole === "provider"
      ? "Mekaniker"
      : conv?.otherRole === "owner"
      ? "Bådejer"
      : conv?.other_role === "provider"
      ? "Mekaniker"
      : conv?.other_role === "owner"
      ? "Bådejer"
      : "Modpart")
  );
}

function senderPrefix(conv, myId) {
  const senderId = conv?.lastSenderId ?? conv?.last_sender_id ?? null;
  if (senderId && myId && senderId === myId) return "Dig";

  // hvis I sender senderRole med:
  const role = conv?.lastSenderRole ?? conv?.last_sender_role ?? null;
  if (role === "provider") return "Mekaniker";
  if (role === "owner") return "Bådejer";

  return otherLabelFromConv(conv);
}

/**
 * Shared Messages Home
 *
 * Props:
 * - styles: REQUIRED (StyleSheet)
 * - headerTitle: string (default "Beskeder")
 * - emptyTitle / emptySubtitle: strings
 * - chatRouteName: string (default "Chat")
 * - toChatParams: (conv, myId) => object  (default { chatId, jobId })
 * - wrapInSafeArea: boolean (default true)
 * - safeAreaEdges: array (default ["top"])
 */
export default function MessagesHomeScreen({
  styles,
  headerTitle = "Beskeder",
  emptyTitle = "Ingen samtaler endnu",
  emptySubtitle = "Åbn en chat fra en opgave for at starte en samtale.",
  chatRouteName = "Chat",
  toChatParams,
  wrapInSafeArea = true,
  safeAreaEdges = ["top"],
}) {
  const navigation = useNavigation();

  const [sessionReady, setSessionReady] = useState(false);
  const [myId, setMyId] = useState(null);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all"); // "all" | "unread"

  // Hvis der ER stack-header (nogle steder), så sæt titel, men vi renderer også egen header.
  useEffect(() => {
    navigation.setOptions?.({ title: headerTitle });
  }, [navigation, headerTitle]);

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
      const arr = Array.isArray(list) ? list : [];
      // Sortér nyeste øverst
      arr.sort((a, b) => toMs(b?.lastMessageAt) - toMs(a?.lastMessageAt));
      setRows(arr);
    } catch (e) {
      console.warn("[MessagesHome] fetch error:", e?.message || e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [sessionReady, myId]);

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
    const params =
      typeof toChatParams === "function"
        ? toChatParams(conv, myId)
        : { chatId: conv?.id, jobId: conv?.jobId };

    navigation.navigate(chatRouteName, params);
  };

  const counts = useMemo(() => {
    let unread = 0;
    for (const c of rows) {
      if (getUnreadInfo(c, myId).isUnread) unread += 1;
    }
    return { all: rows.length, unread };
  }, [rows, myId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    return rows.filter((c) => {
      const { isUnread } = getUnreadInfo(c, myId);
      if (filter === "unread" && !isUnread) return false;

      if (!q) return true;

      const title = String(c?.serviceName || "Samtale").toLowerCase();
      const other = String(otherLabelFromConv(c) || "").toLowerCase();
      const preview = String(extractPreview(c?.lastMessage) || "").toLowerCase();

      return (title + " " + other + " " + preview).includes(q);
    });
  }, [rows, myId, query, filter]);

  const renderItem = ({ item }) => {
    const title = item?.serviceName || "Samtale";
    const time = item?.lastMessageAt ? shortDate(item.lastMessageAt) : "";

    const { isUnread, unreadCount } = getUnreadInfo(item, myId);

    const who = senderPrefix(item, myId);
    const previewRaw = extractPreview(item?.lastMessage);
    const preview = previewRaw?.trim() ? previewRaw : "Ingen beskeder endnu";
    const subtitle = `${who}: ${preview}`;

    const avatarLabel = (otherLabelFromConv(item)?.trim()?.[0] || title?.trim()?.[0] || "•")
      .toUpperCase();

    return (
      <TouchableOpacity
        style={[styles.row, isUnread && styles.rowUnread]}
        onPress={() => openChat(item)}
        activeOpacity={0.85}
      >
        <View style={[styles.avatar, isUnread && styles.avatarUnread]}>
          <Text style={[styles.avatarText, isUnread && styles.avatarTextUnread]}>
            {avatarLabel}
          </Text>
        </View>

        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <Text style={[styles.rowTitle, isUnread && styles.rowTitleUnread]} numberOfLines={1}>
              {title}
            </Text>

            <View style={styles.rowRight}>
              <Text style={[styles.time, isUnread && styles.timeUnread]}>{time}</Text>
              {isUnread ? (
                unreadCount > 0 ? (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadBadgeText}>
                      {unreadCount > 99 ? "99+" : String(unreadCount)}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.unreadDot} />
                )
              ) : null}
            </View>
          </View>

          <Text style={[styles.rowSub, isUnread && styles.rowSubUnread]} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const Body = (
    <View style={styles.screen}>
      {/* Airbnb-ish header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={styles.headerTitle}>{headerTitle}</Text>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color="#64748B" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Søg i beskeder"
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {!!query && Platform.OS !== "ios" ? (
            <TouchableOpacity onPress={() => setQuery("")} style={styles.clearBtn}>
              <Ionicons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Chips */}
        <View style={styles.chipsRow}>
          <TouchableOpacity
            onPress={() => setFilter("all")}
            style={[styles.chip, filter === "all" && styles.chipActive]}
            activeOpacity={0.85}
          >
            <Text style={[styles.chipText, filter === "all" && styles.chipTextActive]}>
              Alle{counts.all ? ` (${counts.all})` : ""}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setFilter("unread")}
            style={[styles.chip, filter === "unread" && styles.chipActive]}
            activeOpacity={0.85}
          >
            <Text style={[styles.chipText, filter === "unread" && styles.chipTextActive]}>
              Usete{counts.unread ? ` (${counts.unread})` : ""}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Body */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.helper}>Henter samtaler…</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{emptyTitle}</Text>
          <Text style={styles.emptySub}>{emptySubtitle}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(it) => String(it.id)}
          renderItem={renderItem}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.listContent}
        />
      )}
    </View>
  );

  if (!wrapInSafeArea) return Body;

  return (
    <SafeAreaView style={styles.screen} edges={safeAreaEdges}>
      {Body}
    </SafeAreaView>
  );
}
