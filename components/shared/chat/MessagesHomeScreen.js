// components/shared/chat/MessagesHomeScreen.js
import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Platform,
  Modal,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import { fetchConversationsForUser } from "../../../services/chatService";
import { registerAndUpsertPushToken } from "../../../services/notifications/push"; // ret sti hvis nødvendig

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

  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return "";
    if (s === "[object Object]") return "Ny besked";

    if ((s.startsWith("{") && s.endsWith("}")) || (s.startsWith("[") && s.endsWith("]"))) {
      try {
        const obj = JSON.parse(s);
        return extractPreview(obj);
      } catch {}
    }
    return s;
  }

  if (typeof raw === "object") {
    const text = String(raw?.text ?? raw?.message ?? raw?.body ?? "").trim();
    const image = raw?.image_path ?? raw?.imagePath ?? raw?.image_url ?? raw?.imageUrl ?? null;
    const file = raw?.file_path ?? raw?.filePath ?? raw?.attachment ?? raw?.file ?? null;

    if (image) return text ? `📷 ${text}` : "📷 Billede";
    if (file) return text ? `📎 ${text}` : "📎 Vedhæftning";
    if (text) return text;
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
  const unreadCount = Number(conv?.unreadCount ?? conv?.unread_count ?? conv?.unread ?? 0) || 0;
  if (unreadCount > 0) return { isUnread: true, unreadCount };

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

  const role = conv?.lastSenderRole ?? conv?.last_sender_role ?? null;
  if (role === "provider") return "Mekaniker";
  if (role === "owner") return "Bådejer";

  return otherLabelFromConv(conv);
}

function parseJsonMaybe(v) {
  if (!v) return null;
  if (typeof v === "object") return v;
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return null;
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  }
  return null;
}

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

  // Notifications UI
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifs, setNotifs] = useState([]);

  // Derivér unread count direkte fra notifs (så den aldrig “hænger”)
  const unreadNotifCount = useMemo(
    () => (notifs || []).filter((n) => !n?.read_at).length,
    [notifs]
  );

  // --- Debounce / throttle for conversation refresh (så realtime ikke spammer RPC) ---
  const convRefreshTimer = useRef(null);
  const convRefreshInFlight = useRef(false);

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

  // Register push token once logged in
  useEffect(() => {
    if (!myId) return;
    registerAndUpsertPushToken().catch((e) =>
      console.warn("[Push] register error:", e?.message || e)
    );
  }, [myId]);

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
      arr.sort((a, b) => toMs(b?.lastMessageAt) - toMs(a?.lastMessageAt));
      setRows(arr);
    } catch (e) {
      console.warn("[MessagesHome] fetch error:", e?.message || e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [sessionReady, myId]);

  const fetchConversationsSilent = useCallback(async () => {
    if (!sessionReady || !myId) return;
    if (convRefreshInFlight.current) return;

    convRefreshInFlight.current = true;
    try {
      const list = await fetchConversationsForUser(myId);
      const arr = Array.isArray(list) ? list : [];
      arr.sort((a, b) => toMs(b?.lastMessageAt) - toMs(a?.lastMessageAt));
      setRows(arr);
    } catch (e) {
      console.warn("[MessagesHome] silent fetch error:", e?.message || e);
    } finally {
      convRefreshInFlight.current = false;
    }
  }, [sessionReady, myId]);

  const scheduleConversationsRefresh = useCallback(() => {
    if (convRefreshTimer.current) clearTimeout(convRefreshTimer.current);
    convRefreshTimer.current = setTimeout(() => {
      fetchConversationsSilent();
    }, 250);
  }, [fetchConversationsSilent]);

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

  const openChat = useCallback(
    (conv) => {
      const params =
        typeof toChatParams === "function"
          ? toChatParams(conv, myId)
          : { chatId: conv?.id, jobId: conv?.jobId };

      navigation.navigate(chatRouteName, params);
    },
    [navigation, chatRouteName, toChatParams, myId]
  );

  const counts = useMemo(() => {
    let unread = 0;
    for (const c of rows) if (getUnreadInfo(c, myId).isUnread) unread += 1;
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

  // ----- Notifications: fetch + mark read -----
  const fetchNotifications = useCallback(async () => {
    if (!myId) return;

    setNotifLoading(true);
    try {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, type, title, body, data, read_at, created_at")
        .eq("user_id", myId)
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;

      const arr = Array.isArray(data) ? data : [];
      setNotifs(arr);
    } catch (e) {
      console.warn("[MessagesHome] fetchNotifications error:", e?.message || e);
    } finally {
      setNotifLoading(false);
    }
  }, [myId]);

  // Hent notifikationer automatisk (så badge opdaterer uden at åbne modal)
  useEffect(() => {
    if (!myId) return;
    fetchNotifications();
  }, [myId, fetchNotifications]);

  // Og også ved fokus (så det altid er friskt)
  useFocusEffect(
    useCallback(() => {
      if (!myId) return;
      fetchNotifications();
    }, [myId, fetchNotifications])
  );

  const markNotificationRead = useCallback(
    async (id) => {
      if (!myId || !id) return;
      const now = new Date().toISOString();

      // optimistic
      setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: now } : n)));

      const { error } = await supabase
        .from("notifications")
        .update({ read_at: now })
        .eq("id", id)
        .eq("user_id", myId);

      if (error) console.warn("[MessagesHome] mark read error:", error.message);
    },
    [myId]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!myId) return;
    const now = new Date().toISOString();

    // optimistic
    setNotifs((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: now })));

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .eq("user_id", myId)
      .is("read_at", null);

    if (error) console.warn("[MessagesHome] mark all read error:", error.message);
  }, [myId]);

  // Realtime: notifications INSERT + UPDATE
  useEffect(() => {
    if (!myId) return;

    const ch = supabase
      .channel(`notifications:${myId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${myId}`,
        },
        (payload) => {
          const row = payload?.new;
          if (!row?.id) return;

          setNotifs((prev) => {
            // dedupe
            if (prev.some((n) => n.id === row.id)) return prev;
            return [row, ...prev].slice(0, 50);
          });

          // Hvis der kommer chat_message -> opdatér samtalelisten live
          if (row?.type === "chat_message") {
            scheduleConversationsRefresh();
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${myId}`,
        },
        (payload) => {
          const row = payload?.new;
          if (!row?.id) return;

          setNotifs((prev) => {
            const idx = prev.findIndex((n) => n.id === row.id);
            if (idx === -1) {
              // hvis vi ikke havde den (fx app startede senere), så tilføj den
              return [row, ...prev].slice(0, 50);
            }
            const copy = [...prev];
            copy[idx] = { ...copy[idx], ...row };
            return copy;
          });
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(ch);
      } catch {}
    };
  }, [myId, scheduleConversationsRefresh]);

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
          <Text style={[styles.avatarText, isUnread && styles.avatarTextUnread]}>{avatarLabel}</Text>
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
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={styles.headerTitle}>{headerTitle}</Text>

          <TouchableOpacity
            onPress={() => {
              setNotifOpen(true);
              fetchNotifications();
            }}
            style={styles.headerIconBtn}
            activeOpacity={0.85}
          >
            <Ionicons name="notifications-outline" size={20} color="#0F172A" />
            {unreadNotifCount > 0 ? (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>
                  {unreadNotifCount > 99 ? "99+" : String(unreadNotifCount)}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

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

      {/* Notifications modal */}
      <Modal
        visible={notifOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifOpen(false)}
      >
        <Pressable style={styles.notifOverlay} onPress={() => setNotifOpen(false)}>
          <Pressable style={styles.notifSheet} onPress={() => {}}>
            <View style={styles.notifHeader}>
              <Text style={styles.notifTitle}>Notifikationer</Text>

              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <TouchableOpacity
                  onPress={markAllNotificationsRead}
                  style={styles.notifActionBtn}
                  activeOpacity={0.85}
                >
                  <Text style={styles.notifActionText}>Markér alle læst</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setNotifOpen(false)}
                  style={[styles.notifCloseBtn, { marginLeft: 10 }]}
                  activeOpacity={0.85}
                >
                  <Ionicons name="close" size={18} color="#0F172A" />
                </TouchableOpacity>
              </View>
            </View>

            {notifLoading ? (
              <View style={styles.notifLoading}>
                <ActivityIndicator />
                <Text style={styles.notifLoadingText}>Henter…</Text>
              </View>
            ) : notifs.length === 0 ? (
              <View style={styles.notifEmpty}>
                <Text style={styles.notifEmptyTitle}>Ingen notifikationer endnu</Text>
                <Text style={styles.notifEmptySub}>Når der kommer nyt, vises det her.</Text>
              </View>
            ) : (
              <FlatList
                data={notifs}
                keyExtractor={(it) => String(it.id)}
                contentContainerStyle={styles.notifList}
                renderItem={({ item }) => {
                  const unread = !item.read_at;

                  const dataObj = parseJsonMaybe(item?.data) || {};
                  const convId = dataObj?.conversation_id ?? dataObj?.conversationId ?? null;

                  return (
                    <TouchableOpacity
                      style={[styles.notifRow, unread && styles.notifRowUnread]}
                      activeOpacity={0.85}
                      onPress={async () => {
                        await markNotificationRead(item.id);

                        if (item.type === "chat_message" && convId) {
                          setNotifOpen(false);
                          navigation.navigate(chatRouteName, { chatId: convId });
                        }
                      }}
                    >
                      <View
                        style={[styles.notifDot, unread ? styles.notifDotOn : styles.notifDotOff]}
                      />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.notifRowTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.notifRowBody} numberOfLines={2}>
                          {item.body}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );

  if (!wrapInSafeArea) return Body;

  return (
    <SafeAreaView style={styles.screen} edges={safeAreaEdges}>
      {Body}
    </SafeAreaView>
  );
}
