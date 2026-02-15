// /components/mechanics/requests/RequestMediaViewerScreen.js
import React, { useCallback, useMemo, useState } from "react";
import { View, Text, TouchableOpacity, StatusBar } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import ImageViewing from "react-native-image-viewing";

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
        HeaderComponent={(props) => {
          const imageIndex = Number(props?.imageIndex ?? startIndex ?? 0);
          const safeIndex = Number.isFinite(imageIndex) ? imageIndex : 0;

          return (
            <SafeAreaView style={viewerStyles.header} pointerEvents="box-none">
              <TouchableOpacity onPress={close} style={viewerStyles.headerBtn} activeOpacity={0.9}>
                <Ionicons name="close" size={22} color="#fff" />
              </TouchableOpacity>

              <View style={viewerStyles.headerCenter}>
                <Text style={viewerStyles.headerText}>
                  {safeIndex + 1}/{images.length}
                </Text>
              </View>

              <View style={viewerStyles.headerBtnGhost} />
            </SafeAreaView>
          );
        }}
        FooterComponent={() => (
          <SafeAreaView style={viewerStyles.footer} pointerEvents="none">
            <Text style={viewerStyles.footerText}>Pinch for at zoome • Swipe for næste</Text>
          </SafeAreaView>
        )}
      />
    </View>
  );
}
