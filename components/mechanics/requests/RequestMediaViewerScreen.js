import React, { useCallback, useMemo, useState, useRef } from "react";
import { View, Text, TouchableOpacity, StatusBar, ActivityIndicator, SafeAreaView } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import ImageViewing from "react-native-image-viewing";
import { Video, ResizeMode } from "expo-av";

import viewerStyles from "../../../styles/mechanics/requests/mediaViewerStyles";

/**
 * IMAGE VIEWER (pinch-to-zoom, swipe)
 * route.params:
 *  - images: [{ uri: string }]
 *  - startIndex: number
 */
export function RequestMediaViewerScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  const images = useMemo(() => route?.params?.images || [], [route?.params?.images]);
  const startIndex = Math.max(0, Number(route?.params?.startIndex || 0));

  const [visible, setVisible] = useState(true);

  const close = useCallback(() => {
    setVisible(false);
    navigation.goBack();
  }, [navigation]);

  if (!images?.length) return null;

  return (
    <View style={viewerStyles.root}>
      <StatusBar hidden />

      <ImageViewing
        images={images}
        imageIndex={Math.min(startIndex, images.length - 1)}
        visible={visible}
        onRequestClose={close}
        swipeToCloseEnabled
        doubleTapToZoomEnabled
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

  if (!uri) return null;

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
export default RequestMediaViewerScreen;
export { RequestMediaViewerScreen, RequestVideoViewerScreen };