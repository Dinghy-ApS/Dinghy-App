import React from "react";
import { View, Text, TouchableOpacity, Image } from "react-native";

export default function JobCard({ job, onPress, styles, variant = "tile" }) {
  if (!job) return null;

  const title = job.service_name || job.title || "Opgave";
  const meta = job.meta || "";
  const price = job.priceLabel || "—";

  // Simple badge (fx Fleksibel)
  const showFlex =
    String(job?.deadline_type || "").toLowerCase().includes("fleks") ||
    String(job?.deadlineLabel || "").toLowerCase().includes("fleks");

  if (variant === "tile") {
    return (
      <TouchableOpacity
        style={styles.tileCard}
        onPress={onPress}
        activeOpacity={0.9}
      >
        <View style={styles.tileImageWrap}>
          {job.image_url ? (
            <Image source={{ uri: job.image_url }} style={styles.tileImage} resizeMode="cover" />
          ) : (
            <View style={styles.tileImagePlaceholder}>
              <Text style={styles.tileImagePlaceholderText}>HarborHub</Text>
            </View>
          )}

          {/* Heart (placeholder – kan kobles til “favorit” senere) */}
          <View style={styles.tileHeart}>
            <Text style={styles.tileHeartText}>♡</Text>
          </View>

          {showFlex && (
            <View style={styles.tileBadge}>
              <Text style={styles.tileBadgeText}>Fleksibel</Text>
            </View>
          )}
        </View>

        <Text style={styles.tileTitle} numberOfLines={1}>
          {title}
        </Text>

        {!!meta && (
          <Text style={styles.tileMeta} numberOfLines={2}>
            {meta}
          </Text>
        )}

        <Text style={styles.tilePrice}>{price}</Text>
      </TouchableOpacity>
    );
  }

  // fallback (hvis I senere vil have row/list variant)
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardPrice}>{price}</Text>
      {!!meta && <Text style={styles.cardMeta}>{meta}</Text>}
    </TouchableOpacity>
  );
}
