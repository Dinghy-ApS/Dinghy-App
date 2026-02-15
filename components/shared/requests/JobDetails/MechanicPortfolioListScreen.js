import React, { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, ActivityIndicator, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import RequestImage from "../RequestImage";
import { listProviderPublicPortfolio } from "../../../../services/providersService";

function fmtDate(v) {
  if (!v) return "—";
  try {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("da-DK");
  } catch {
    return "—";
  }
}

function DKK(n) {
  const x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return "—";
  return new Intl.NumberFormat("da-DK", {
    style: "currency",
    currency: "DKK",
    maximumFractionDigits: 0,
  }).format(x);
}

export default function MechanicPortfolioListScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const providerId = route?.params?.providerId || null;

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async (nextPage = 0, append = false) => {
    if (!providerId) return;
    if (append) setLoadingMore(true);
    else setLoading(true);

    try {
      const res = await listProviderPublicPortfolio({ providerId, page: nextPage, pageSize: 12 });
      setItems((prev) => (append ? [...prev, ...(res?.items || [])] : res?.items || []));
      setHasMore(!!res?.hasMore);
      setPage(nextPage);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [providerId]);

  useEffect(() => {
    navigation.setOptions({ title: "Tidligere opgaver" });
  }, [navigation]);

  useEffect(() => {
    load(0, false);
  }, [load]);

  const renderItem = ({ item }) => (
    <View style={S.card}>
      <View style={S.thumbWrap}>
        <RequestImage
          value={item?.image_url || item?.media?.[0]?.path || null}
          imageStyle={S.thumb}
          placeholderStyle={S.thumbPlaceholder}
          placeholderText="HarborHub"
        />
      </View>

      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={S.title} numberOfLines={1}>{item?.title || "Serviceopgave"}</Text>
        <Text style={S.meta} numberOfLines={1}>{item?.category || "Service"} • {fmtDate(item?.completed_at)}</Text>
        {!!item?.boat_type ? (
          <Text style={S.meta} numberOfLines={1}>Bådtype: {item.boat_type}</Text>
        ) : null}
        {!!item?.description && (
          <Text style={S.desc} numberOfLines={3}>{item.description}</Text>
        )}
        <View style={S.row}>
          <Ionicons name="cash-outline" size={14} color="#64748B" />
          <Text style={S.meta}>{DKK(item?.price_min)}</Text>
        </View>
      </View>
    </View>
  );

  if (!providerId) {
    return (
      <View style={S.center}>
        <Text style={S.muted}>Mangler mekaniker-id.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={S.center}>
        <ActivityIndicator />
        <Text style={S.muted}>Henter portfolio…</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(x) => String(x.id)}
      renderItem={renderItem}
      contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
      ListEmptyComponent={<Text style={S.muted}>Ingen offentlige opgaver endnu.</Text>}
      onEndReachedThreshold={0.35}
      onEndReached={() => {
        if (loadingMore || !hasMore) return;
        load(page + 1, true);
      }}
      ListFooterComponent={
        loadingMore ? (
          <View style={{ paddingVertical: 12 }}>
            <ActivityIndicator />
          </View>
        ) : null
      }
    />
  );
}

const S = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#F5F8FB" },
  muted: { color: "#64748B", fontWeight: "700", textAlign: "center" },
  card: {
    flexDirection: "row",
    gap: 10,
    borderWidth: 1,
    borderColor: "#D2DBE4",
    borderRadius: 14,
    backgroundColor: "#fff",
    padding: 10,
    marginBottom: 10,
  },
  thumbWrap: { width: 84, height: 84, borderRadius: 10, overflow: "hidden" },
  thumb: { width: "100%", height: "100%" },
  thumbPlaceholder: { width: "100%", height: "100%", backgroundColor: "#EEF2F7" },
  title: { fontWeight: "900", color: "#0F172A", fontSize: 15 },
  meta: { color: "#64748B", fontWeight: "700", fontSize: 12 },
  desc: { marginTop: 4, color: "#334155", fontWeight: "700", fontSize: 12, lineHeight: 17 },
  row: { marginTop: 6, flexDirection: "row", alignItems: "center", gap: 4 },
});
