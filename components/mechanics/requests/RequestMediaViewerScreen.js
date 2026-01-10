// /components/mechanics/requests/RequestMediaViewerScreen.js
import React, { useCallback, useMemo, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StatusBar, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import ImageViewing from "react-native-image-viewing";
import { Video, ResizeMode } from "expo-av";

import viewerStyles from "../../../styles/mechanics/requests/mediaViewerStyles";

function normalizeImagesParam(input) {
  const arr = Array.isArray(input) ? input : [];
  const out = [];

  for (const x of arr) {
    if (!x) continue;
    if (typeof x === "string") {
      out.push({ uri: x });
      continue;
    }
    if (typeof x === "object" && typeof x.uri === "string" && x.uri) {
      out.push({ uri: x.uri });
    }
  }

  // dedupe på uri
  const seen = new Set();
  return out.filter((i) => {
    const k = String(i.uri);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * IMAGE VIEWER (fullscreen + swipe + pinch)
 * route.params:
 *  - images: [{ uri: string }]  (eller [string])
 *  - startIndex: number
 */
export default function RequestMediaViewerScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  const images = useMemo(
    () => normalizeImagesParam(route?.params?.images),
    [route?.params?.images]
  );

  const startIndex = useMemo(() => {
    const n = Number(route?.params?.startIndex || 0);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(n, Math.max(0, images.length - 1)));
  }, [route?.params?.startIndex, images.length]);

  const [visible, setVisible] = useState(true);

  const close = useCallback(() => {
    // Luk modal-vieweren (ImageViewing) og pop screen
    setVisible(false);
    navigation.goBack();
  }, [navigation]);

  // IMPORTANT: hvis images mangler, viser vi IKKE bare null (som giver “hvid skærm” uden UI)
  if (!images.length) {
    return (
      <View style={viewerStyles.root}>
        <StatusBar hidden />
        <SafeAreaView style={viewerStyles.fallbackWrap}>
          <TouchableOpacity onPress={close} style={viewerStyles.headerBtn} activeOpacity={0.9}>
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>

          <View style={viewerStyles.fallbackCenter}>
            <Ionicons name="image-outline" size={46} color="rgba(255,255,255,0.85)" />
            <Text style={viewerStyles.fallbackTitle}>Ingen billeder</Text>
            <Text style={viewerStyles.fallbackSub}>
              Der blev ikke sendt billeder med til viewer.
            </Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={viewerStyles.root}>
      <StatusBar hidden />

      <ImageViewing
        images={images}
        imageIndex={startIndex}
        visible={visible}
        onRequestClose={close}
        swipeToCloseEnabled
        doubleTapToZoomEnabled
        backgroundColor="#000"
        HeaderComponent={({ imageIndex }) => (
          <SafeAreaView style={viewerStyles.header} pointerEvents="box-none">
            <TouchableOpacity onPress={close} style={viewerStyles.headerBtn} activeOpacity={0.9}>
              <Ionicons name="close" size={22} color="#fff" />
            </TouchableOpacity>

            <View style={viewerStyles.headerCenter}>
              <Text style={viewerStyles.headerText}>
                {imageIndex + 1}/{images.length}
              </Text>
            </View>

            <View style={viewerStyles.headerBtnGhost} />
          </SafeAreaView>
        )}
        FooterComponent={() => (
          <SafeAreaView style={viewerStyles.footer} pointerEvents="none">
            <Text style={viewerStyles.footerText}>Pinch for at zoome • Swipe for næste</Text>
          </SafeAreaView>
        )}
      />
    </View>
  );
}

/**
 * VIDEO VIEWER (fullscreen player)
 * route.params:
 *  - uri: string
 *  - title?: string
 */
export function RequestVideoViewerScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  const uri = route?.params?.uri || null;
  const title = route?.params?.title || "Video";

  const [ready, setReady] = useState(false);
  const videoRef = useRef(null);

  const close = useCallback(() => navigation.goBack(), [navigation]);

  if (!uri) {
    return (
      <View style={viewerStyles.videoRoot}>
        <StatusBar hidden />
        <SafeAreaView style={viewerStyles.fallbackWrap}>
          <TouchableOpacity onPress={close} style={viewerStyles.headerBtn} activeOpacity={0.9}>
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>

          <View style={viewerStyles.fallbackCenter}>
            <Ionicons name="videocam-outline" size={46} color="rgba(255,255,255,0.85)" />
            <Text style={viewerStyles.fallbackTitle}>Ingen video</Text>
            <Text style={viewerStyles.fallbackSub}>Der blev ikke sendt en video-URL.</Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={viewerStyles.videoRoot}>
      <StatusBar hidden />

      <SafeAreaView style={viewerStyles.videoHeader} pointerEvents="box-none">
        <TouchableOpacity onPress={close} style={viewerStyles.headerBtn} activeOpacity={0.9}>
          <Ionicons name="close" size={22} color="#fff" />
        </TouchableOpacity>

        <View style={viewerStyles.videoHeaderCenter}>
          <Text style={viewerStyles.videoTitle} numberOfLines={1}>
            {title}
          </Text>
        </View>

        <View style={viewerStyles.headerBtnGhost} />
      </SafeAreaView>

      <View style={viewerStyles.videoStage}>
        <Video
          ref={videoRef}
          source={{ uri }}
          style={viewerStyles.video}
          resizeMode={ResizeMode.CONTAIN}
          useNativeControls
          shouldPlay
          isLooping={false}
          onReadyForDisplay={() => setReady(true)}
        />

        {!ready && (
          <View style={viewerStyles.videoLoading}>
            <ActivityIndicator />
            <Text style={viewerStyles.videoLoadingText}>Indlæser video…</Text>
          </View>
        )}
      </View>

      <SafeAreaView style={viewerStyles.videoFooter} pointerEvents="none">
        <Text style={viewerStyles.footerText}>Brug native controls til afspilning</Text>
      </SafeAreaView>
    </View>
  );
}
