// /components/shared/NotificationsScreen.js
import React, { useEffect, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { auth, db } from "../../firebase";
import { collection, onSnapshot, orderBy, query, updateDoc, doc, where, getDocs, writeBatch } from "firebase/firestore";

const COLORS = {
  bg: "#FAF7F5",
  card: "#FFFFFF",
  ink: "#222222",
  sub: "#555555",
  border: "#EDEDED",
  accent: "#2563EB",
  muted: "#8A8A8A",
};

const S = {
  screen: { flex: 1, backgroundColor: COLORS.bg, padding: 16 },
  headerRow: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  title: { fontSize: 20, fontWeight: "700", color: COLORS.ink },
  spacer: { flex: 1 },
  markBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#EEF2FF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E0E7FF",
  },
  markBtnText: { color: COLORS.accent, fontWeight: "600" },

  itemWrap: { marginBottom: 10 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  row: { flexDirection: "row", gap: 10 },
  iconWrap: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "#EFF6FF", borderWidth: 1, borderColor: "#DBEAFE",
    marginTop: 2,
  },
  nTitle: { fontWeight: "700", color: COLORS.ink, fontSize: 15 },
  nBody: { color: COLORS.sub, marginTop: 4 },
  nMeta: { color: COLORS.muted, marginTop: 6, fontSize: 12 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#EF4444", marginLeft: 6 },
  empty: { marginTop: 40, alignItems: "center" },
  emptyTitle: { fontWeight: "700", color: COLORS.ink, fontSize: 16, marginTop: 8 },
  emptyText: { color: COLORS.sub, marginTop: 4 },
};

export default function NotificationsScreen() {
  const uid = auth.currentUser?.uid;
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(true);

  // Hent liste (seneste først)
  useEffect(() => {
    if (!uid) return;
    const qRef = query(
      collection(db, "users", uid, "notifications"),
      orderBy("createdAt", "desc")
    );
    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const arr = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setRows(arr);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub?.();
  }, [uid]);

  // Marker alle ulæste som læst
  async function markAllAsRead() {
    if (!uid) return;
    const qUnread = query(collection(db, "users", uid, "notifications"), where("read", "==", false));
    const snap = await getDocs(qUnread);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.forEach((d) => batch.update(doc(db, "users", uid, "notifications", d.id), { read: true }));
    await batch.commit();
  }

  // Marker én som læst (onPress på item)
  async function markOne(notifId) {
    if (!uid || !notifId) return;
    await updateDoc(doc(db, "users", uid, "notifications", notifId), { read: true });
  }

  function formatDate(ts) {
    try {
      const d = ts?.toDate?.() ?? ts;
      return d ? new Date(d).toLocaleString("da-DK") : "";
    } catch { return ""; }
  }

  if (loading) {
    return (
      <View style={[S.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator />
        <Text style={{ marginTop: 8, color: COLORS.sub }}>Henter notifikationer…</Text>
      </View>
    );
  }

  return (
    <View style={S.screen}>
      <View style={S.headerRow}>
        <Text style={S.title}>Notifikationer</Text>
        <View style={S.spacer} />
        <TouchableOpacity style={S.markBtn} onPress={markAllAsRead}>
          <Text style={S.markBtnText}>Markér alle som læst</Text>
        </TouchableOpacity>
      </View>

      {!rows || rows.length === 0 ? (
        <View style={S.empty}>
          <Feather name="bell-off" size={24} color={COLORS.muted} />
          <Text style={S.emptyTitle}>Ingen notifikationer</Text>
          <Text style={S.emptyText}>Du får besked her, når der er nyt.</Text>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(it) => it.id}
          ItemSeparatorComponent={() => <View style={{ height: 6 }} />}
          renderItem={({ item }) => (
            <TouchableOpacity style={S.itemWrap} onPress={() => markOne(item.id)} activeOpacity={0.8}>
              <View style={S.card}>
                <View style={S.row}>
                  <View style={S.iconWrap}>
                    <Feather name="bell" size={18} color={COLORS.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <Text style={S.nTitle}>{item.title || "Notifikation"}</Text>
                      {!item.read && <View style={S.unreadDot} />}
                    </View>
                    {!!item.body && <Text style={S.nBody}>{item.body}</Text>}
                    <Text style={S.nMeta}>{formatDate(item.createdAt)}</Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}