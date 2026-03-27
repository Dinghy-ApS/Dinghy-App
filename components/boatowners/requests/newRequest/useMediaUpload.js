// components/boatowners/requests/newRequest/useMediaUpload.js
import { useCallback } from "react";
import { Platform, ActionSheetIOS } from "react-native";
import * as ImagePicker from "expo-image-picker";

import DinghyAlert from "../../../../services/DinghyAlert";
import {
  useDraftStore,
  usePatchNewRequestDraft,
} from "../../../../stores/useDraftStore";

export const MAX_MEDIA = 10;

function normalizePickedAssets(assets = []) {
  return (assets || [])
    .filter((a) => a?.uri)
    .map((a) => ({
      uri: a.uri,
      type: String(a.type || "image"),
      fileName: a.fileName || a.uri.split("/").pop() || "file",
      fileSize: a.fileSize || 0,
      width: a.width,
      height: a.height,
      duration: a.duration,
    }));
}

/**
 * Manages media assets (photos/videos) for a new service request.
 *
 * @returns {{
 *   mediaAssets,
 *   addAssets, removeAsset,
 *   pickMediaFromLibrary, openCameraMenu,
 * }}
 */
export default function useMediaUpload() {
  const mediaAssets = useDraftStore((state) => state.newRequest.mediaAssets);
  const patchNewRequestDraft = usePatchNewRequestDraft();
  const setMediaAssets = useCallback(
    (nextValue) => {
      patchNewRequestDraft((draft) => ({
        mediaAssets:
          typeof nextValue === "function"
            ? nextValue(draft.mediaAssets)
            : nextValue,
      }));
    },
    [patchNewRequestDraft]
  );

  const addAssets = useCallback((assets) => {
    const incoming = normalizePickedAssets(assets);
    if (!incoming.length) return;

    setMediaAssets((prev) => {
      const merged = [...prev];
      for (const a of incoming) {
        if (merged.some((m) => m.uri === a.uri)) continue;
        merged.push(a);
        if (merged.length >= MAX_MEDIA) break;
      }
      return merged;
    });
  }, []);

  const removeAsset = useCallback((uri) => {
    setMediaAssets((prev) => prev.filter((m) => m.uri !== uri));
  }, []);

  const pickMediaFromLibrary = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til dine billeder/videoer", { type: "warning" });
      return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        allowsMultipleSelection: true,
        selectionLimit: MAX_MEDIA,
        quality: 0.7,
        base64: false,
        allowsEditing: false,
      });
      if (!result.canceled) addAssets(result.assets || []);
    } catch {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        quality: 0.7,
        base64: false,
        allowsEditing: false,
      });
      if (!result.canceled) addAssets(result.assets || []);
    }
  }, [addAssets]);

  const takePhoto = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til kameraet", { type: "warning" });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
      base64: false,
    });
    if (!result.canceled) addAssets(result.assets || []);
  }, [addAssets]);

  const takeVideo = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til kameraet", { type: "warning" });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      base64: false,
      videoMaxDuration: 30,
    });
    if (!result.canceled) addAssets(result.assets || []);
  }, [addAssets]);

  const openCameraMenu = useCallback(() => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ["Annuller", "Tag billede", "Tag video"], cancelButtonIndex: 0 },
        (buttonIndex) => {
          if (buttonIndex === 1) takePhoto();
          if (buttonIndex === 2) takeVideo();
        }
      );
    } else {
      DinghyAlert.custom({
        title: "Kamera",
        message: "Vælg hvad du vil tage",
        actions: [
          { label: "Annuller", style: "cancel", onPress: () => {} },
          { label: "Tag billede", style: "primary", onPress: takePhoto },
          { label: "Tag video", style: "primary", onPress: takeVideo },
        ],
      });
    }
  }, [takePhoto, takeVideo]);

  const clearMedia = useCallback(() => setMediaAssets([]), []);

  return { mediaAssets, addAssets, removeAsset, pickMediaFromLibrary, openCameraMenu, clearMedia };
}
