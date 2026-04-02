import React from "react";
import { View, Text, TextInput, TouchableOpacity, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import styles from "../../../../../styles/boatowners/requests/newRequestStyles";

export default function DetailsStep({
  SectionHeader,
  description,
  setDescription,
  mediaAssets,
  removeAsset,
  pickMediaFromLibrary,
  openCameraMenu,
  prettyMediaLabel,
}) {
  return (
    <>
      <View style={styles.card}>
        <SectionHeader icon="document-text-outline" title="Beskrivelse" />
        <View style={styles.inputWrapper}>
          <TextInput
            style={[styles.input, styles.inputMultiline]}
            placeholder="Beskriv opgaven"
            value={description}
            onChangeText={setDescription}
            multiline
          />
          <Text style={{ fontSize: 12, color: (description || "").length > 2000 ? "#DC2626" : "#94A3B8", textAlign: "right", marginTop: 4 }}>
            {(description || "").length} / 2000
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <SectionHeader icon="images-outline" title="Billeder & video (valgfrit)" />

        <View style={styles.imagesRow}>
          <TouchableOpacity
            style={[styles.outlineBtn, styles.mediaBtn]}
            onPress={pickMediaFromLibrary}
            activeOpacity={0.9}
          >
            <View style={styles.btnRow}>
              <Ionicons name="image-outline" size={18} color={styles._iconPrimary.color} />
              <Text style={styles.outlineBtnText}>Fra galleri</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.outlineBtn, styles.mediaBtn]}
            onPress={openCameraMenu}
            activeOpacity={0.9}
          >
            <View style={styles.btnRow}>
              <Ionicons name="camera-outline" size={18} color={styles._iconPrimary.color} />
              <Text style={styles.outlineBtnText}>Kamera</Text>
            </View>
          </TouchableOpacity>
        </View>

        {mediaAssets.length > 0 && (
          <View style={styles.attachmentsWrap}>
            {mediaAssets.map((asset, idx) => (
              <View key={asset.uri} style={styles.attachmentRow}>
                {asset.type === "image" ? (
                  <Image source={{ uri: asset.uri }} style={styles.attachmentThumb} />
                ) : (
                  <View style={styles.attachmentThumbVideo}>
                    <Ionicons name="videocam" size={22} color={styles._iconPrimary.color} />
                    <Text style={styles.attachmentVideoText}>VIDEO</Text>
                  </View>
                )}

                <View style={styles.attachmentMeta}>
                  <Text style={styles.attachmentTitle}>{prettyMediaLabel(asset, idx)}</Text>
                  <Text style={styles.attachmentSub}>Klar til upload</Text>
                </View>

                <TouchableOpacity onPress={() => removeAsset(asset.uri)} activeOpacity={0.8}>
                  <Text style={styles.removeText}>Fjern</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>
    </>
  );
}
