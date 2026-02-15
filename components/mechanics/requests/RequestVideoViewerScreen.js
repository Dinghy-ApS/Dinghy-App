// /components/mechanics/requests/RequestVideoViewerScreen.js
import React, { useCallback, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StatusBar, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { Video, ResizeMode } from "expo-av";

import viewerStyles from "../../../styles/mechanics/requests/mediaViewerStyles";

export default function RequestVideoViewerScreen() {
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
