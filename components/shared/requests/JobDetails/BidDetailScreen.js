// components/shared/requests/JobDetails/BidDetailScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, Alert, StyleSheet, ScrollView } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../../supabase";
import { rejectBid } from "../../../../services/requestsService";

/* ---------- helpers ---------- */
const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";

function initialsFromName(name) {
  const s = String(name || "").trim();
  if (!s) return "M";
  const parts = s.split(" ").filter(Boolean);
  const chars = parts.slice(0, 2).map((x) => x[0]?.toUpperCase()).filter(Boolean);
  return chars.join("") || "M";
}

const fmtDate = (iso) => {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    const date = d.toLocaleDateString("da-DK");
    const time = d.toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" });
    return `${date} kl. ${time}`;
  } catch {
    return "—";
  }
};

async function acceptBidSafe(jobId, bidId) {
  // 1) Prøv RPC først
  const { data, error } = await supabase.rpc("accept_bid", { p_bid_id: bidId });
  if (!error) return data;

  // 2) fallback (client-side)
  const { data: bid, error: bErr } = await supabase
    .from("bids")
    .select("id,service_request_id,provider_id,price,status")
    .eq("id", bidId)
    .eq("service_request_id", jobId)
    .maybeSingle();

  if (bErr) throw bErr;
  if (!bid) throw new Error("Bud findes ikke.");

  const providerId = bid.provider_id || null;
  const price = Number(bid.price);

  if (!providerId) throw new Error("Bud mangler provider_id.");
  if (!Number.isFinite(price) || price <= 0) throw new Error("Bud mangler gyldig pris.");

  const acceptedAtIso = new Date().toISOString();

  const { error: rErr } = await supabase
    .from("service_requests")
    .update({
      status: "assigned",
      provider_id: providerId,
      accepted_bid_id: bidId,
      accepted_provider_id: providerId,
      accepted_price: price,
      accepted_at: acceptedAtIso,
      updated_at: acceptedAtIso,
    })
    .eq("id", jobId);

  if (rErr) throw rErr;

  const { error: accErr } = await supabase.from("bids").update({ status: "accepted" }).eq("id", bidId);
  if (accErr) throw accErr;

  await supabase
    .from("bids")
    .update({ status: "rejected" })
    .eq("service_request_id", jobId)
    .neq("id", bidId)
    .eq("status", "active");

  return true;
}

export default function BidDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  const jobId = route?.params?.jobId;
  const bidId = route?.params?.bidId;

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [job, setJob] = useState(null);
  const [bid, setBid] = useState(null);

  const [provider, setProvider] = useState(null);

  const canChoose = useMemo(() => String(job?.status || "open") === "open", [job]);

  useEffect(() => {
    navigation?.setOptions?.({ headerShown: false });
  }, [navigation]);

  const load = useCallback(async () => {
    if (!jobId || !bidId) return;

    setLoading(true);

    try {
      const [{ data: jobRow, error: jErr }, { data: bidRow, error: bErr }] = await Promise.all([
        supabase
          .from("service_requests")
          .select("id,status,accepted_bid_id,accepted_provider_id,accepted_price,accepted_at")
          .eq("id", jobId)
          .maybeSingle(),
        supabase
          .from("bids")
          .select("id,service_request_id,provider_id,price,message,status,created_at,updated_at")
          .eq("id", bidId)
          .eq("service_request_id", jobId)
          .maybeSingle(),
      ]);

      if (jErr) throw jErr;
      if (bErr) throw bErr;

      setJob(jobRow || null);
      setBid(bidRow || null);

      const pid = bidRow?.provider_id ? String(bidRow.provider_id) : null;
      if (pid) {
        const { data: summary } = await supabase.rpc("get_provider_public_summaries", {
          p_profile_ids: [pid],
        });

        const s = Array.isArray(summary) ? summary[0] : null;

        setProvider({
          name: s?.company_name || s?.full_name || "Mekaniker",
          avgRating: Number(s?.avg_rating || 0),
          reviewCount: Number(s?.rating_count || 0),
        });
      } else {
        setProvider(null);
      }
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke hente buddet.");
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }, [jobId, bidId, navigation]);

  useEffect(() => {
    load();
  }, [load]);

  const onAccept = useCallback(async () => {
    if (!jobId || !bidId || busy) return;
    if (!canChoose) return Alert.alert("Låst", "Opgaven er ikke længere åben.");

    Alert.alert("Accepter bud?", `Du accepterer buddet på ${DKK(bid?.price)}.`, [
      { text: "Fortryd", style: "cancel" },
      {
        text: "Accepter",
        style: "default",
        onPress: async () => {
          try {
            setBusy(true);
            await acceptBidSafe(jobId, bidId);

            // ✅ send flash besked tilbage til JobDetail (samme screen)
            navigation.navigate("JobDetail", {
              jobId,
              viewAs: "owner",
              focus: "bids",
              flash: "✅ Bud accepteret! Opgaven er rykket til fanen “I gang”.",
            });
          } catch (e) {
            Alert.alert("Fejl", e?.message || "Kunne ikke acceptere buddet.");
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }, [jobId, bidId, busy, canChoose, bid?.price, navigation]);

  const onReject = useCallback(async () => {
    if (!bidId || busy) return;
    if (!canChoose) return Alert.alert("Låst", "Opgaven er ikke længere åben.");

    Alert.alert("Afvis bud?", "Buddet bliver afvist.", [
      { text: "Fortryd", style: "cancel" },
      {
        text: "Afvis",
        style: "destructive",
        onPress: async () => {
          try {
            setBusy(true);
            await rejectBid(bidId);

            navigation.navigate("JobDetail", {
              jobId,
              viewAs: "owner",
              focus: "bids",
              flash: "✅ Bud afvist.",
            });
          } catch (e) {
            Alert.alert("Fejl", e?.message || "Kunne ikke afvise buddet.");
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }, [bidId, busy, canChoose, navigation, jobId]);

  if (loading) {
    return (
      <View style={s.loader}>
        <ActivityIndicator />
        <Text style={s.loaderText}>Henter bud…</Text>
      </View>
    );
  }

  if (!bid) {
    return (
      <View style={s.loader}>
        <Text style={s.loaderText}>Bud findes ikke.</Text>
      </View>
    );
  }

  const name = provider?.name || "Ukendt mekaniker";

  return (
    <View style={s.root}>
      {/* Topbar */}
      <View style={s.topBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.85}>
          <Ionicons name="chevron-back" size={18} color={s._iconDark.color} />
        </TouchableOpacity>

        <Text style={s.topTitle}>Bud detaljer</Text>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {/* Provider card */}
        <View style={s.card}>
          <View style={s.row}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>{initialsFromName(name)}</Text>
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.name} numberOfLines={1}>
                {name}
              </Text>

              <Text style={s.sub}>
                {provider?.avgRating ? `★ ${provider.avgRating.toFixed(1)}  ` : "—  "}
                {!!provider?.reviewCount ? `(${provider.reviewCount} anmeldelser)` : ""}
              </Text>
            </View>
          </View>

          <View style={s.priceBox}>
            <Text style={s.price}>{DKK(bid.price)}</Text>
            <Text style={s.priceSub}>Sendt: {fmtDate(bid.created_at)}</Text>
          </View>

          <View style={s.messageBox}>
            <Text style={s.messageTitle}>Besked</Text>
            <Text style={s.messageText}>{bid.message ? bid.message : "Ingen besked"}</Text>
          </View>
        </View>

        {/* Actions */}
        {canChoose ? (
          <View style={{ marginTop: 14, gap: 10 }}>
            <TouchableOpacity
              style={[s.primaryBtn, busy && s.disabled]}
              onPress={onAccept}
              disabled={busy}
              activeOpacity={0.9}
            >
              <View style={s.btnRow}>
                <Ionicons name="checkmark-circle-outline" size={18} color={s._iconOnPrimary.color} />
                <Text style={s.primaryText}>{busy ? "Arbejder…" : "Accepter bud"}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[s.dangerBtn, busy && s.disabled]}
              onPress={onReject}
              disabled={busy}
              activeOpacity={0.9}
            >
              <View style={s.btnRow}>
                <Ionicons name="close-circle-outline" size={18} color={s._iconDanger.color} />
                <Text style={s.dangerText}>Afvis bud</Text>
              </View>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={s.locked}>
            <Ionicons name="lock-closed-outline" size={18} color={s._iconMuted.color} />
            <Text style={s.lockedText}>Opgaven er låst – bud kan ikke ændres.</Text>
          </View>
        )}
      </ScrollView>
    </View>


  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F3F6FB" },

  loader: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  loaderText: { fontWeight: "800", color: "#64748b" },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },

  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E6EAF2",
    alignItems: "center",
    justifyContent: "center",
  },

  topTitle: { fontWeight: "950", color: "#0B1220" },

  content: { padding: 16, paddingBottom: 24 },

  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E6EAF2",
    padding: 14,
  },

  row: { flexDirection: "row", alignItems: "center", gap: 12 },

  avatar: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontWeight: "950", color: "#0B5FA5", fontSize: 16 },

  name: { fontWeight: "950", color: "#0B1220", fontSize: 16 },
  sub: { marginTop: 4, fontWeight: "800", color: "#64748b" },

  priceBox: { marginTop: 14, padding: 12, borderRadius: 16, backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E6EAF2" },
  price: { fontSize: 24, fontWeight: "950", color: "#0B5FA5" },
  priceSub: { marginTop: 6, fontWeight: "800", color: "#64748b" },

  messageBox: { marginTop: 12, padding: 12, borderRadius: 16, backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E6EAF2" },
  messageTitle: { fontWeight: "950", color: "#0B1220", marginBottom: 6 },
  messageText: { fontWeight: "800", color: "#334155", lineHeight: 18 },

  btnRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },

  primaryBtn: { backgroundColor: "#0B5FA5", paddingVertical: 14, borderRadius: 16, alignItems: "center" },
  primaryText: { color: "#fff", fontWeight: "950", fontSize: 15 },

  dangerBtn: { backgroundColor: "#FFF1F2", borderWidth: 1, borderColor: "#FECACA", paddingVertical: 13, borderRadius: 16, alignItems: "center" },
  dangerText: { color: "#EF4444", fontWeight: "950", fontSize: 15 },

  locked: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E6EAF2",
    padding: 12,
    borderRadius: 16,
  },
  lockedText: { color: "#64748b", fontWeight: "900", flex: 1 },

  disabled: { opacity: 0.6 },

  _iconDark: { color: "#0B1220" },
  _iconMuted: { color: "#64748b" },
  _iconOnPrimary: { color: "#FFFFFF" },
  _iconDanger: { color: "#EF4444" },
});
