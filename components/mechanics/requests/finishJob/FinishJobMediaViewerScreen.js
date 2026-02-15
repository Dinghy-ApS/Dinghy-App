// components/mechanics/requests/finishJob/FinishJobMediaViewerScreen.js
import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, Image, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, useFocusEffect } from "@react-navigation/native";

import styles, { finishJobColors } from "../../../../styles/mechanics/requests/finishJobStyles";

let ExpoVideoModule = null;
try {
  ExpoVideoModule = require("expo-video");
} catch {
  ExpoVideoModule = null;
}

export default function FinishJobMediaViewerScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  const kind = route?.params?.kind; // "image" | "video"
  const uri = route?.params?.uri;
  const label = route?.params?.label || "";

  const [chrome, setChrome] = useState(true);
  const isVideo = kind === "video";
  const VideoView = ExpoVideoModule?.VideoView || null;
  const useVideoPlayer = ExpoVideoModule?.useVideoPlayer || null;
  const canPlayVideo = Boolean(VideoView && useVideoPlayer);

  const player = canPlayVideo
    ? useVideoPlayer(uri, (p) => {
        p.loop = false;
        p.play();
      })
    : null;

  useFocusEffect(() => {
    return () => {
      try {
        player?.pause?.();
      } catch {}
    };
  });

  useEffect(() => {
    // når uri changes: autoplay
    if (!isVideo || !canPlayVideo) return;
    try {
      player?.play?.();
    } catch {}
  }, [isVideo, player, canPlayVideo]);

  if (!uri) {
    return (
      <SafeAreaView style={styles.viewerFallbackSafe}>
        <Text style={styles.viewerFallbackText}>Mangler fil…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.viewerSafe}>
      <Pressable style={styles.viewerBody} onPress={() => setChrome((v) => !v)}>
        {isVideo && canPlayVideo ? (
          <VideoView
            player={player}
            style={styles.viewerMedia}
            allowsFullscreen
            allowsPictureInPicture
          />
        ) : isVideo ? (
          <View style={styles.viewerFallbackContent}>
            <Ionicons name="videocam-off-outline" size={40} color="rgba(255,255,255,0.8)" />
            <Text style={styles.viewerFallbackText}>
              Video-afspilning er ikke tilgængelig i denne build.
            </Text>
          </View>
        ) : (
          <Image source={{ uri }} style={styles.viewerMedia} resizeMode="contain" />
        )}

        {chrome ? (
          <View style={styles.viewerTopBar}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.viewerClose} activeOpacity={0.9}>
              <Ionicons name="close" size={22} color={finishJobColors.white} />
            </TouchableOpacity>

            <View style={styles.fill}>
              <Text style={styles.viewerTitle} numberOfLines={1}>
                {isVideo ? "Video" : "Billede"} {label ? `• ${label}` : ""}
              </Text>
              <Text style={styles.viewerHint}>Tryk på skærmen for at skjule/vis kontrol</Text>
            </View>

            <View style={styles.viewerHeaderSpacer} />
          </View>
        ) : null}
      </Pressable>
    </SafeAreaView>
  );
}
