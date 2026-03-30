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
import AsyncStorage from "@react-native-async-storage/async-storage";

import { supabase } from "../../../supabase";
import { fetchConversationsForUser, markConversationRead } from "../../../services/chatService";
import ProfileAvatar from "../requests/ProfileAvatar";

import defaultStyles, { C } from "../../../styles/shared/chat/messagesHomeStyles";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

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
  const hasExplicitUnreadSource =
    conv?.unreadCount != null || conv?.unread_count != null || conv?.unread != null;

  if (unreadCount > 0) return { isUnread: true, unreadCount };
  if (hasExplicitUnreadSource) return { isUnread: false, unreadCount: 0 };

  const lastReadAt = conv?.lastReadAt ?? conv?.last_read_at ?? null;
  const lastMessageAt = conv?.lastMessageAt ?? conv?.last_message_at ?? null;
  const lastSenderId = conv?.lastSenderId ?? conv?.last_sender_id ?? null;

  if (lastReadAt && lastMessageAt) {
    const isUnread = toMs(lastMessageAt) > toMs(lastReadAt);
    return { isUnread, unreadCount: isUnread ? 1 : 0 };
  }

  // Fallback: marker som ulæst når seneste besked kommer fra modparten.
  if (lastMessageAt && myId && lastSenderId && String(lastSenderId) !== String(myId)) {
    return { isUnread: true, unreadCount: 1 };
  }

  return { isUnread: false, unreadCount: 0 };
}

function otherLabelFromConv(conv) {
  const name =
    conv?.otherName ||
    conv?.other_name ||
    conv?.otherFullName ||
    conv?.other_full_name ||
    null;

  if (name && String(name).trim()) return String(name).trim();

  const role = conv?.otherRole || conv?.other_role || null;
  if (role === "provider") return "Mekaniker";
  if (role === "owner") return "Bådejer";
  return "Modpart";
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
  styles: stylesOverride,
  headerTitle = "Beskeder",
  centerHeaderTitle = false,
  emptyTitle = "Ingen samtaler endnu",
  emptySubtitle = "Åbn en chat fra en opgave for at starte en samtale.",
  chatRouteName = "Chat",
  toChatParams,
  wrapInSafeArea = true,
  safeAreaEdges = ["top"],
  hideNavigationHeader = true,
}) {
  const styles = stylesOverride || defaultStyles;
  const navigation = useNavigation();

  const [sessionReady, setSessionReady] = useState(false);
  const [myId, setMyId] = useState(null);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all"); // "all" | "unread" | "archived"

  // Archive state — null means not yet loaded from storage
  const [archivedIds, setArchivedIds] = useState(null);

  // Notifications UI
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifs, setNotifs] = useState([]);

  const unreadNotifCount = useMemo(
    () => (notifs || []).filter((n) => !n?.read_at).length,
    [notifs]
  );

  const convRefreshTimer = useRef(null);
  const convRefreshInFlight = useRef(false);

  useEffect(() => {
    navigation.setOptions?.(
      hideNavigationHeader
        ? { title: headerTitle, headerShown: false }
        : { title: headerTitle }
    );
  }, [navigation, headerTitle, hideNavigationHeader]);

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

  // Load archived IDs from AsyncStorage when myId is available
  useEffect(() => {
    if (!myId) return;
    const key = `messages_archived_ids_${myId}`;
    AsyncStorage.getItem(key)
      .then((raw) => {
        try {
          const arr = raw ? JSON.parse(raw) : [];
          setArchivedIds(new Set(Array.isArray(arr) ? arr.map(String) : []));
        } catch {
          setArchivedIds(new Set());
        }
      })
      .catch(() => setArchivedIds(new Set()));
  }, [myId]);

  const saveArchivedIds = useCallback((newSet) => {
    setArchivedIds(newSet);
    if (!myId) return;
    const key = `messages_archived_ids_${myId}`;
    AsyncStorage.setItem(key, JSON.stringify([...newSet])).catch(() => {});
  }, [myId]);

  const INACTIVE_JOB_STATUSES = new Set([
    "cancelled", "canceled", "annulleret",
    "completed", "done", "closed", "reviewed", "paid",
    "deleted",
  ]);

  // Auto-archive conversations whose job is no longer active, or inactive for 30+ days
  useEffect(() => {
    if (!archivedIds || rows.length === 0) return;
    const now = Date.now();
    let changed = false;
    const newSet = new Set(archivedIds);
    for (const c of rows) {
      const id = String(c?.id || "");
      if (!id || newSet.has(id)) continue;

      const jobStatus = String(c?.jobStatus || "").toLowerCase();
      if (jobStatus && INACTIVE_JOB_STATUSES.has(jobStatus)) {
        newSet.add(id);
        changed = true;
        continue;
      }

      const lastMs = toMs(c?.lastMessageAt ?? c?.last_message_at);
      if (lastMs > 0 && now - lastMs > THIRTY_DAYS_MS) {
        newSet.add(id);
        changed = true;
      }
    }
    if (changed) saveArchivedIds(newSet);
  }, [rows, archivedIds, saveArchivedIds]);

  const toggleArchive = useCallback((conv) => {
    const id = String(conv?.id || "");
    if (!id || !archivedIds) return;
    const newSet = new Set(archivedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    saveArchivedIds(newSet);
  }, [archivedIds, saveArchivedIds]);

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

  const markConversationLocallyRead = useCallback((conversationId) => {
    const convId = String(conversationId || "").trim();
    if (!convId) return;

    const now = new Date().toISOString();
    setRows((prev) =>
      (prev || []).map((row) => {
        if (String(row?.id || "") !== convId) return row;
        return {
          ...row,
          unreadCount: 0,
          unread_count: 0,
          unread: 0,
          lastReadAt: now,
          last_read_at: now,
        };
      })
    );
  }, []);

  const openChat = useCallback(
    (conv) => {
      const convId = String(conv?.id || "").trim();
      if (convId && myId) {
        markConversationLocallyRead(convId);
        markConversationRead(convId, myId).catch((e) => {
          console.warn("[MessagesHome] markConversationRead error:", e?.message || e);
        });
      }

      const params =
        typeof toChatParams === "function"
          ? toChatParams(conv, myId)
          : {
              chatId: conv?.id,
              jobId: conv?.jobId,
              otherName: otherLabelFromConv(conv),
              otherAvatar: conv?.otherAvatar || conv?.other_avatar || null,
            };

      navigation.navigate(chatRouteName, params);
    },
    [navigation, chatRouteName, toChatParams, myId, markConversationLocallyRead]
  );

  const counts = useMemo(() => {
    const ids = archivedIds || new Set();
    let unread = 0;
    let archived = 0;
    let all = 0;
    for (const c of rows) {
      const id = String(c?.id || "");
      if (ids.has(id)) {
        archived++;
        continue;
      }
      all++;
      if (getUnreadInfo(c, myId).isUnread) unread++;
    }
    return { all, unread, archived };
  }, [rows, myId, archivedIds]);

  const filtered = useMemo(() => {
    const ids = archivedIds || new Set();
    const q = query.trim().toLowerCase();

    return rows.filter((c) => {
      const id = String(c?.id || "");
      const isArchived = ids.has(id);

      if (filter === "archived") {
        if (!isArchived) return false;
      } else {
        if (isArchived) return false;
        if (filter === "unread" && !getUnreadInfo(c, myId).isUnread) return false;
      }

      if (!q) return true;

      const other = String(otherLabelFromConv(c) || "").toLowerCase();
      const service = String(c?.serviceName || "").toLowerCase();
      const preview = String(extractPreview(c?.lastMessage) || "").toLowerCase();

      return (other + " " + service + " " + preview).includes(q);
    });
  }, [rows, myId, query, filter, archivedIds]);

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

      setNotifs(Array.isArray(data) ? data : []);
    } catch (e) {
      console.warn("[MessagesHome] fetchNotifications error:", e?.message || e);
    } finally {
      setNotifLoading(false);
    }
  }, [myId]);

  useEffect(() => {
    if (!myId) return;
    fetchNotifications();
  }, [myId, fetchNotifications]);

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

    setNotifs((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: now })));

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .eq("user_id", myId)
      .is("read_at", null);

    if (error) console.warn("[MessagesHome] mark all read error:", error.message);
  }, [myId]);

  useEffect(() => {
    if (!myId) return;

    const ch = supabase
      .channel(`notifications:${myId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${myId}` },
        (payload) => {
          const row = payload?.new;
          if (!row?.id) return;

          setNotifs((prev) => {
            if (prev.some((n) => n.id === row.id)) return prev;
            return [row, ...prev].slice(0, 50);
          });

          if (row?.type === "chat_message") scheduleConversationsRefresh();
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "notifications", filter: `user_id=eq.${myId}` },
        (payload) => {
          const row = payload?.new;
          if (!row?.id) return;

          setNotifs((prev) => {
            const idx = prev.findIndex((n) => n.id === row.id);
            if (idx === -1) return [row, ...prev].slice(0, 50);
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

  const renderRow = ({ item }) => {
    const title = otherLabelFromConv(item) || "Modpart";
    const time = item?.lastMessageAt ? shortDate(item.lastMessageAt) : "";

    const { isUnread, unreadCount } = getUnreadInfo(item, myId);

    const who = senderPrefix(item, myId);
    const previewRaw = extractPreview(item?.lastMessage);
    const preview = previewRaw?.trim() ? previewRaw : "Ingen beskeder endnu";
    const subtitle = `${who}: ${preview}`;
    const avatarValue = item?.otherAvatar || item?.other_avatar || null;
    const serviceName = item?.serviceName || item?.service_name || null;

    const avatarLabel = (otherLabelFromConv(item)?.trim()?.[0] || title?.trim()?.[0] || "")
      .toUpperCase();

    return (
      <TouchableOpacity
        style={[styles.row, isUnread && styles.rowUnread]}
        onPress={() => openChat(item)}
        onLongPress={() => toggleArchive(item)}
        delayLongPress={500}
        activeOpacity={0.85}
      >
        <ProfileAvatar
          value={avatarValue}
          name={title}
          placeholderText={avatarLabel}
          containerStyle={[styles.avatar, isUnread && styles.avatarUnread]}
          imageStyle={styles.avatarImage}
          textStyle={[styles.avatarText, isUnread && styles.avatarTextUnread]}
        />

        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <Text style={[styles.rowTitle, isUnread && styles.rowTitleUnread]} numberOfLines={1}>
              {title}
            </Text>

            <View style={styles.rowRight}>
              <Text style={[styles.time, isUnread && styles.timeUnread]}>{time}</Text>

              {isUnread ? (
                unreadCount > 1 ? (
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

          {!!serviceName && (
            <Text style={styles.rowService} numberOfLines={1}>
              {serviceName}
            </Text>
          )}

          <Text style={[styles.rowSub, isUnread && styles.rowSubUnread]} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const activeEmptyTitle = filter === "archived" ? "Ingen arkiverede samtaler" : emptyTitle;
  const activeEmptySubtitle =
    filter === "archived"
      ? "Annullerede, færdige og inaktive samtaler arkiveres automatisk. Hold nede på en samtale for at arkivere/gendanne manuelt."
      : emptySubtitle;

  const Body = (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          {centerHeaderTitle ? <View style={styles.headerTopSide} /> : null}
          <Text style={[styles.headerTitle, centerHeaderTitle && styles.headerTitleCentered]}>
            {headerTitle}
          </Text>

          <TouchableOpacity
            onPress={() => {
              setNotifOpen(true);
              fetchNotifications();
            }}
            style={styles.headerIconBtn}
            activeOpacity={0.85}
          >
            <Ionicons name="notifications-outline" size={20} color={C.text} />
            {unreadNotifCount > 0 ? (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>
                  {unreadNotifCount > 99 ? "99+" : String(unreadNotifCount)}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color={C.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Søg i beskeder"
            placeholderTextColor={C.inputPlaceholder}
            style={styles.searchInput}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />

          {!!query && Platform.OS !== "ios" ? (
            <TouchableOpacity onPress={() => setQuery("")} style={styles.clearBtn}>
              <Ionicons name="close" size={18} color={C.muted} />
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
              Aktive{counts.all ? ` (${counts.all})` : ""}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setFilter("unread")}
            style={[styles.chip, filter === "unread" && styles.chipActive]}
            activeOpacity={0.85}
          >
            <Text style={[styles.chipText, filter === "unread" && styles.chipTextActive]}>
              Ikke sete{counts.unread ? ` (${counts.unread})` : ""}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setFilter("archived")}
            style={[styles.chip, filter === "archived" && styles.chipActive]}
            activeOpacity={0.85}
          >
            <Text style={[styles.chipText, filter === "archived" && styles.chipTextActive]}>
              Arkiveret{counts.archived ? ` (${counts.archived})` : ""}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.helper}>Henter samtaler…</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIconWrap}>
            <Ionicons
              name={filter === "archived" ? "archive-outline" : "chatbubbles-outline"}
              size={36}
              color={C.muted}
            />
          </View>
          <Text style={styles.emptyTitle}>{activeEmptyTitle}</Text>
          <Text style={styles.emptySub}>{activeEmptySubtitle}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(it) => String(it.id)}
          renderItem={renderRow}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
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

              <View style={styles.notifHeaderActions}>
                <TouchableOpacity
                  onPress={markAllNotificationsRead}
                  style={styles.notifActionBtn}
                  activeOpacity={0.85}
                >
                  <Text style={styles.notifActionText}>Markér alle læst</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setNotifOpen(false)}
                  style={[styles.notifCloseBtn, styles.notifCloseBtnWithMargin]}
                  activeOpacity={0.85}
                >
                  <Ionicons name="close" size={18} color={C.text} />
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
                          markConversationLocallyRead(convId);
                          if (myId) {
                            markConversationRead(convId, myId).catch((e) => {
                              console.warn("[MessagesHome] markConversationRead error:", e?.message || e);
                            });
                          }
                          const conv = rows.find((r) => String(r?.id) === String(convId));
                          const otherName =
                            (conv ? otherLabelFromConv(conv) : null) ||
                            dataObj?.sender_name ||
                            dataObj?.senderName ||
                            null;
                          const otherAvatar =
                            conv?.otherAvatar ||
                            conv?.other_avatar ||
                            dataObj?.sender_avatar ||
                            dataObj?.senderAvatar ||
                            null;
                          navigation.navigate(
                            chatRouteName,
                            otherName
                              ? { chatId: convId, otherName, otherAvatar }
                              : { chatId: convId, otherAvatar }
                          );
                          return;
                        }

                        if (item.type === "bid_received") {
                          const jobId =
                            dataObj?.job_id ??
                            dataObj?.jobId ??
                            dataObj?.service_request_id ??
                            dataObj?.serviceRequestId ??
                            null;

                          if (jobId) {
                            setNotifOpen(false);
                            navigation.navigate("JobDetail", {
                              jobId,
                              viewAs: "owner",
                              focus: "bids",
                            });
                          }
                          return;
                        }

                        if (item.type === "bid_rejected") {
                          const jobId =
                            dataObj?.job_id ??
                            dataObj?.jobId ??
                            dataObj?.service_request_id ??
                            dataObj?.serviceRequestId ??
                            null;

                          if (jobId) {
                            setNotifOpen(false);
                            navigation.navigate("JobDetail", {
                              jobId,
                              viewAs: "provider",
                            });
                          }
                          return;
                        }

                        if (item.type === "job_started") {
                          const jobId =
                            dataObj?.job_id ??
                            dataObj?.jobId ??
                            dataObj?.service_request_id ??
                            dataObj?.serviceRequestId ??
                            null;

                          if (jobId) {
                            setNotifOpen(false);
                            navigation.navigate("JobStatus", {
                              jobId,
                              viewAs: "owner",
                            });
                          }
                          return;
                        }

                        if (item.type === "job_completed") {
                          const jobId =
                            dataObj?.job_id ??
                            dataObj?.jobId ??
                            dataObj?.service_request_id ??
                            dataObj?.serviceRequestId ??
                            null;

                          if (jobId) {
                            setNotifOpen(false);
                            navigation.navigate("JobStatus", {
                              jobId,
                              viewAs: "owner",
                            });
                          }
                          return;
                        }

                        if (item.type === "job_deadline_expired") {
                          const jobId =
                            dataObj?.job_id ??
                            dataObj?.jobId ??
                            dataObj?.service_request_id ??
                            dataObj?.serviceRequestId ??
                            null;

                          if (jobId) {
                            setNotifOpen(false);
                            navigation.navigate("JobDetail", {
                              jobId,
                              viewAs: "owner",
                            });
                          }
                          return;
                        }

                        if (item.type === "service_reminder") {
                          const entryId = dataObj?.entry_id ?? dataObj?.entryId ?? null;
                          const boatId = dataObj?.boat_id ?? dataObj?.boatId ?? null;

                          setNotifOpen(false);

                          if (entryId) {
                            navigation.navigate("OwnerServiceBookEntry", { entryId });
                            return;
                          }

                          if (boatId) {
                            navigation.navigate("OwnerServiceBookTimeline", { boatId });
                          }
                          return;
                        }

                        if (item.type === "payment_received") {
                          const jobId =
                            dataObj?.job_id ??
                            dataObj?.jobId ??
                            dataObj?.service_request_id ??
                            dataObj?.serviceRequestId ??
                            null;

                          if (jobId) {
                            setNotifOpen(false);
                            navigation.navigate("JobStatus", {
                              jobId,
                              viewAs: "provider",
                            });
                          }
                          return;
                        }

                        if (item.type === "provider_job_match") {
                          const jobId =
                            dataObj?.job_id ??
                            dataObj?.jobId ??
                            dataObj?.service_request_id ??
                            dataObj?.serviceRequestId ??
                            null;

                          if (jobId) {
                            setNotifOpen(false);
                            navigation.navigate("JobDetail", {
                              jobId,
                              viewAs: "provider",
                            });
                          }
                        }
                      }}
                    >
                      <View style={[styles.notifDot, unread ? styles.notifDotOn : styles.notifDotOff]} />
                      <View style={styles.notifRowContent}>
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
