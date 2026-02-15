// components/mechanics/requests/finishJob/FinishJobMediaScreen.js
import React, { useMemo } from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";

import styles from "../../../../styles/mechanics/requests/finishJobStyles";
import { MEDIA_TYPES, useFinishJob } from "./FinishJobContext";

function MediaPreview({ item }) {
  if (item?.media_kind === "video") {
    return (
      <View style={styles.mediaThumbWrap}>
        {item.thumbUri ? (
          <Image source={{ uri: item.thumbUri }} style={styles.mediaImg} />
        ) : (
          <View style={styles.videoPreview}>
            <Ionicons name="play" size={22} color="#fff" />
            <Text style={styles.videoPreviewText}>Video</Text>
          </View>
        )}

        <View style={styles.playBadge}>
          <Ionicons name="play" size={16} color="#fff" />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.mediaThumbWrap}>
      <Image source={{ uri: item.localUri }} style={styles.mediaImg} />
    </View>
  );
}

export default function FinishJobMediaScreen() {
  const navigation = useNavigation();
  const {
    media,
    pickMedia,
    removeMedia,
    cycleMediaType,
    setMediaCaption,
    mediaDone,
    saving,
  } = useFinishJob();

  const badge = useMemo(() => (mediaDone ? "Udfyldt" : "Mangler"), [mediaDone]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.subScreen}>
        {/* Header */}
        <View style={styles.subHeader}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.subIconBtn} activeOpacity={0.9}>
            <Ionicons name="chevron-back" size={22} color="#0f1f2a" />
          </TouchableOpacity>

          <View style={{ flex: 1 }}>
            <Text style={styles.subHeaderTitle}>Dokumentation</Text>
            <Text style={styles.subHeaderSub}>{badge}</Text>
          </View>

          <View style={{ width: 38 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.mediaHero}>
            <View style={styles.mediaHeroIcon}>
              <Ionicons name="images-outline" size={18} color="#0A84FF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.mediaHeroTitle}>Dokumentation</Text>
              <Text style={styles.mediaHeroSub}>
                Tilføj tydelige billeder/videoer og vælg korrekt kategori.
              </Text>
            </View>
            <View style={[styles.badge, mediaDone ? styles.badgeOk : styles.badgeWarn]}>
              <Text style={[styles.badgeText, mediaDone ? styles.badgeOkText : styles.badgeWarnText]}>
                {badge}
              </Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>Tilføj medier</Text>
          <Text style={styles.sectionHint}>Vælg kategori og tilføj billeder/videoer. Tryk på “type” på et medie for at skifte.</Text>

          <View style={styles.mediaTypeRow}>
            {MEDIA_TYPES.map((t) => (
              <TouchableOpacity
                key={t.key}
                style={styles.mediaTypeBtn}
                onPress={() => pickMedia(t.key)}
                activeOpacity={0.9}
                disabled={saving}
              >
                <Ionicons name="images-outline" size={16} color="#0A84FF" />
                <Text style={styles.mediaTypeBtnText}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {media.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Ingen dokumentation endnu</Text>
              <Text style={styles.emptySub}>Tilføj mindst ét billede eller en video.</Text>
            </View>
          ) : (
            <View style={styles.mediaGrid}>
              {media.map((x) => {
                const typeLabel = MEDIA_TYPES.find((t) => t.key === x.type)?.label || "Andet";
                return (
                  <View key={x.id} style={styles.mediaCard}>
                    <TouchableOpacity
                      activeOpacity={0.9}
                      onPress={() =>
                        navigation.navigate("FinishJobMediaViewer", {
                          kind: x.media_kind,
                          uri: x.localUri,
                          label: typeLabel,
                        })
                      }
                    >
                      <MediaPreview item={x} />
                    </TouchableOpacity>

                    <View style={styles.mediaOverlay}>
                      <TouchableOpacity
                        style={styles.mediaTypePill}
                        onPress={() => cycleMediaType(x.id)}
                        activeOpacity={0.9}
                        disabled={saving}
                      >
                        <Text style={styles.mediaTypePillText}>{typeLabel}</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.mediaTrash}
                        onPress={() => removeMedia(x.id)}
                        activeOpacity={0.9}
                        disabled={saving}
                      >
                        <Ionicons name="trash-outline" size={16} color="#fff" />
                      </TouchableOpacity>
                    </View>

                    <TextInput
                      style={[styles.input, { marginTop: 10 }]}
                      placeholder="Caption (valgfrit)"
                      value={x.caption}
                      onChangeText={(v) => setMediaCaption(x.id, v)}
                      editable={!saving}
                    />
                  </View>
                );
              })}
            </View>
          )}

          <View style={{ height: 26 }} />
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
