// components/mechanics/requests/finishJob/FinishJobMediaViewerScreen.js
import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, Image, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, useFocusEffect } from "@react-navigation/native";
import { VideoView, useVideoPlayer } from "expo-video";

import styles from "../../../../styles/mechanics/requests/finishJobStyles";

export default function FinishJobMediaViewerScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  const kind = route?.params?.kind; // "image" | "video"
  const uri = route?.params?.uri;
  const label = route?.params?.label || "";

  const [chrome, setChrome] = useState(true);
  const isVideo = kind === "video";

  // Player kun relevant hvis video – men hook skal stadig køre stabilt.
  // Vi mount'er kun denne skærm når der ER en uri, så det er safe.
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });

  useFocusEffect(() => {
    return () => {
      try {
        player?.pause?.();
      } catch {}
    };
  });

  useEffect(() => {
    // når uri changes: autoplay
    if (!isVideo) return;
    try {
      player?.play?.();
    } catch {}
  }, [isVideo, player]);

  if (!uri) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#000", justifyContent: "center", alignItems: "center" }}>
        <Text style={{ color: "#fff" }}>Mangler fil…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.viewerSafe}>
      <Pressable style={styles.viewerBody} onPress={() => setChrome((v) => !v)}>
        {isVideo ? (
          <VideoView
            player={player}
            style={styles.viewerMedia}
            allowsFullscreen
            allowsPictureInPicture
          />
        ) : (
          <Image source={{ uri }} style={styles.viewerMedia} resizeMode="contain" />
        )}

        {chrome ? (
          <View style={styles.viewerTopBar}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.viewerClose} activeOpacity={0.9}>
              <Ionicons name="close" size={22} color="#fff" />
            </TouchableOpacity>

            <View style={{ flex: 1 }}>
              <Text style={styles.viewerTitle} numberOfLines={1}>
                {isVideo ? "Video" : "Billede"} {label ? `• ${label}` : ""}
              </Text>
              <Text style={styles.viewerHint}>Tryk på skærmen for at skjule/vis kontrol</Text>
            </View>

            <View style={{ width: 42 }} />
          </View>
        ) : null}
      </Pressable>
    </SafeAreaView>
  );
}
