// components/boatowners/profile/OwnerBoatsScreen.js
import React, { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { View, Text, FlatList, Pressable, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../../../supabase";
import { listenBoats, deleteBoat } from "../../../services/boatsService";
import BoatImage from "../../shared/boats/BoatImage";
import styles, { colors } from "../../../styles/boatowners/profile/ownerBoatsStyles";
import ScreenLoader from "../../shared/ScreenLoader";
import AppAlert from "../../shared/AppAlert";
import useAppAlert from "../../../hooks/useAppAlert";

function typeLabel(t) {
  const s = String(t || "").toLowerCase();
  if (s === "motorboat") return "Motorbåd";
  if (s === "sailboat") return "Sejlbåd";
  return "Båd";
}

export default function OwnerBoatsScreen({ navigation }) {
  const queryClient = useQueryClient();
  const [uid, setUid] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const { alertProps, showConfirm, showAlert } = useAppAlert();

  // Load uid fra auth
  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(({ data }) => {
      if (alive) setUid(data?.user?.id || null);
    });
    return () => { alive = false; };
  }, []);

  // Henter bådlisten — delt cache med OwnerProfileHomeScreen
  const { data: boats = [], isPending: loading, refetch: refetchBoats } = useQuery({
    queryKey: ["ownerBoats", uid],
    queryFn: async () => {
      const { data } = await supabase
        .from("boats")
        .select("id, name, type, model, image_path, length, year")
        .eq("owner_id", uid)
        .order("created_at", { ascending: false });
      return data || [];
    },
    enabled: !!uid,
    staleTime: 5 * 60 * 1000,
  });

  // Realtime: skriv direkte til query-cachen ved boat-ændringer
  useEffect(() => {
    if (!uid) return;
    return listenBoats(
      uid,
      (list) => queryClient.setQueryData(["ownerBoats", uid], Array.isArray(list) ? list : []),
      (err) => console.warn("[OwnerBoats] realtime error:", err?.message || err)
    );
  }, [uid, queryClient]);

  // Refresh ved fokus — holder listen frisk efter create/edit i OwnerBoatForm
  useFocusEffect(
    useCallback(() => {
      if (uid) refetchBoats();
    }, [uid, refetchBoats])
  );

  const onAdd = () => navigation.navigate("OwnerBoatForm", { boatId: null });
  const onEdit = (boatId) => navigation.navigate("OwnerBoatForm", { boatId });

  const onDelete = (boat) => {
    showConfirm(
      "Slet båd?",
      `Vil du permanent slette "${boat?.name || "båden"}"? Dette kan ikke fortrydes.`,
      {
        danger: true,
        confirmLabel: "Slet båd",
        cancelLabel: "Annullér",
        onConfirm: async () => {
          if (!uid || !boat?.id) return;
          try {
            setDeletingId(String(boat.id));
            await deleteBoat(uid, boat.id);
          } catch (e) {
            showAlert("Fejl", e?.message || "Kunne ikke slette båden.", { type: "danger" });
          } finally {
            setDeletingId(null);
          }
        },
      }
    );
  };

  if (loading) {
    return <ScreenLoader message="Henter både…" />;
  }

  return (
    <View style={styles.screen}>
      <AppAlert {...alertProps} />
      <View style={styles.headerRow}>
        <Text style={styles.title}>Mine både</Text>

        <Pressable onPress={onAdd} style={({ pressed }) => [styles.addBtn, pressed && styles.addBtnPressed]}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.addBtnText}>Tilføj</Text>
        </Pressable>
      </View>

      {boats.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Ingen både endnu</Text>
          <Text style={styles.emptyText}>Tilføj din første båd for at kunne oprette opgaver.</Text>

          <Pressable onPress={onAdd} style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}>
            <Text style={styles.primaryBtnText}>Tilføj båd</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={boats}
          keyExtractor={(it) => String(it.id)}
          contentContainerStyle={{ paddingBottom: 16 }}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          renderItem={({ item }) => {
            const deleting = String(item.id) === String(deletingId || "");
            return (
              <Pressable
                onPress={() => onEdit(item.id)}
                style={({ pressed }) => [styles.boatCard, pressed && styles.boatCardPressed]}
              >
                <View style={styles.boatHeaderRow}>
                  <BoatImage
                    value={item?.image_path}
                    imageStyle={styles.boatThumb}
                    placeholderStyle={styles.boatThumbPlaceholder}
                    placeholderText="Ingen"
                  />

                  <View style={styles.boatHeaderTextWrap}>
                    <View style={styles.boatTopRow}>
                      <Text style={styles.boatName} numberOfLines={1}>
                        {item?.name || "Uden navn"}
                      </Text>

                      <View style={styles.pill}>
                        <Text style={styles.pillText}>{typeLabel(item?.type)}</Text>
                      </View>
                    </View>

                    {!!item?.model && <Text style={styles.boatMeta}>Model: {item.model}</Text>}
                  </View>
                </View>

                <View style={styles.actionsRow}>
                  <Pressable onPress={() => onEdit(item.id)} style={styles.actionBtn}>
                    <Ionicons name="create-outline" size={16} color={colors.primary} />
                    <Text style={styles.actionText}>Redigér</Text>
                  </Pressable>

                  <Pressable onPress={() => onDelete(item)} style={[styles.actionBtn, styles.actionDanger]} disabled={deleting}>
                    {deleting ? (
                      <ActivityIndicator />
                    ) : (
                      <>
                        <Ionicons name="trash-outline" size={16} color={colors.danger} />
                        <Text style={[styles.actionText, { color: colors.danger }]}>Slet</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}
