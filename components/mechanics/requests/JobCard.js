// components/mechanics/requests/JobCard.js
import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import RequestImage from "../../shared/requests/RequestImage";

export default function JobCard({ job, onPress, styles, variant = "tile" }) {
  if (!job) return null;

  const title = job.service_name || job.title || "Opgave";
  const price = job.priceLabel || "—";
  const infoRows = Array.isArray(job?.infoRows) ? job.infoRows.filter(Boolean) : [];
  const fallbackMeta = String(job?.meta || "").trim();
  const transportLabel = String(job?.transportLabel || "").trim();
  const transportMode = String(job?.transportMode || "").trim();
  const transportIcon = transportMode === "owner_delivers" ? "car-outline" : "home-outline";

  const imgValue = job?.image_url ?? job?.imageUrl ?? null;

  if (variant === "tile") {
    return (
      <TouchableOpacity style={styles.tileCard} onPress={onPress} activeOpacity={0.9}>
        <View style={styles.tileImageWrap}>
          <RequestImage
            value={imgValue}
            imageStyle={styles.tileImage}
            placeholderStyle={styles.tileImagePlaceholder}
            placeholderText="HarborHub"
          />

          {!!transportLabel && (
            <View style={[styles.tileBadge, transportMode === "owner_delivers" && styles.tileBadgeOwnerDelivers]}>
              <Ionicons
                name={transportIcon}
                size={13}
                color={transportMode === "owner_delivers" ? "#0B5FA5" : "#065F46"}
              />
              <Text
                style={[
                  styles.tileBadgeText,
                  transportMode === "owner_delivers" && styles.tileBadgeTextOwnerDelivers,
                ]}
                numberOfLines={1}
              >
                {transportLabel}
              </Text>
            </View>
          )}
        </View>

        <Text style={styles.tileTitle} numberOfLines={1}>
          {title}
        </Text>

        {!!infoRows.length && (
          <View style={styles.tileInfoList}>
            {infoRows.map((row) => (
              <View key={String(row?.key || row?.label)} style={styles.tileInfoRow}>
                <Ionicons
                  name={String(row?.icon || "ellipse-outline")}
                  size={13}
                  color={styles._iconMeta?.color || "#6B7280"}
                />
                <Text style={styles.tileMeta} numberOfLines={1}>
                  {String(row?.label || "")}
                </Text>
              </View>
            ))}
          </View>
        )}

        {!infoRows.length && !!fallbackMeta && (
          <Text style={styles.tileMeta} numberOfLines={2}>
            {fallbackMeta}
          </Text>
        )}

        <Text style={styles.tilePrice}>{price}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardPrice}>{price}</Text>
      {!!meta && <Text style={styles.cardMeta}>{meta}</Text>}
    </TouchableOpacity>
  );
}
