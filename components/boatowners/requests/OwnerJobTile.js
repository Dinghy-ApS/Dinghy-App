// components/boatowners/requests/OwnerJobTile.js
import React, { useMemo } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";

// ✅ Genbrug RequestImage (samme som mekaniker bruger)
// Hvis din sti er anderledes, så ret den her:
import RequestImage from "../../mechanics/requests/RequestImage";

const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";

export default function OwnerJobTile({
  styles,
  job,
  tab,
  onPress,
  onSeeBids,
  onChat,
  onPay,
  onReview,
}) {
  if (!job) return null;

  const title = job.__title || "Opgave";
  const meta = job.__meta || "";
  const priceLabel = job.__priceLabel || "—";

  const statusKey = job.__statusKey || "unknown";
  const statusLabel = job.__statusLabel || "Ukendt";

  const showFlex = String(job?.__deadlineLabel || "").toLowerCase().includes("fleks");

  const acceptedPrice = Number(job?.acceptedPrice ?? job?.accepted_price ?? NaN);
  const isPaid = statusKey === "paid" || !!job?.payment?.succeededAt;

  const canPay =
    statusKey === "completed" &&
    !isPaid &&
    Number.isFinite(acceptedPrice) &&
    acceptedPrice > 0;

  const canReview =
    isPaid &&
    !job?.reviewGiven &&
    !job?.review_given &&
    !job?.isReviewed;

  const payLabel = useMemo(() => {
    if (!canPay) return "";
    return `Betal nu (${DKK(acceptedPrice)})`;
  }, [canPay, acceptedPrice]);

  return (
    <TouchableOpacity style={styles.tileCard} onPress={onPress} activeOpacity={0.92}>
      {/* Image */}
      <View style={styles.tileImageWrap}>
        <RequestImage
          value={job.__imageUrl}
          imageStyle={styles.tileImage}
          placeholderStyle={styles.tileImagePlaceholder}
          placeholderText="HarborHub"
        />

        {/* Status chip */}
        <View style={[styles.tileStatusChip, styles[`chip_${statusKey}`] || styles.chip_unknown]}>
          <View
            style={[
              styles.tileStatusDot,
              styles[`chipDot_${statusKey}`] || styles.chipDot_unknown,
            ]}
          />
          <Text style={styles.tileStatusText}>{statusLabel}</Text>
        </View>

        {/* Flex badge */}
        {showFlex && (
          <View style={styles.tileBadge}>
            <Text style={styles.tileBadgeText}>Fleksibel</Text>
          </View>
        )}

        {/* Heart placeholder */}
        <View style={styles.tileHeart}>
          <Text style={styles.tileHeartText}>♡</Text>
        </View>
      </View>

      {/* Content */}
      <Text style={styles.tileTitle} numberOfLines={1}>
        {title}
      </Text>

      {!!meta && (
        <Text style={styles.tileMeta} numberOfLines={2}>
          {meta}
        </Text>
      )}

      <Text style={styles.tilePrice}>{priceLabel}</Text>

      {/* Actions */}
      {tab === "open" ? (
        <TouchableOpacity
          style={styles.tilePrimaryCta}
          onPress={onSeeBids}
          activeOpacity={0.9}
        >
          <View style={styles.btnContent}>
            <Ionicons name="pricetags-outline" size={18} color={styles._iconOnPrimary.color} />
            <Text style={styles.tilePrimaryCtaText}>Se bud</Text>
            <Ionicons name="chevron-forward" size={18} color={styles._iconOnPrimary.color} />
          </View>
        </TouchableOpacity>
      ) : (
        <>
          <View style={styles.tileActionsRow}>
            <TouchableOpacity style={styles.tileGhostBtn} onPress={onPress} activeOpacity={0.9}>
              <View style={styles.btnContent}>
                <Ionicons
                  name="document-text-outline"
                  size={18}
                  color={styles._iconOnDark.color}
                />
                <Text style={styles.tileGhostText}>Detaljer</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.tilePrimaryBtn} onPress={onChat} activeOpacity={0.9}>
              <View style={styles.btnContent}>
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={18}
                  color={styles._iconOnPrimary.color}
                />
                <Text style={styles.tilePrimaryBtnText}>Chat</Text>
              </View>
            </TouchableOpacity>
          </View>

          {canPay && (
            <TouchableOpacity style={styles.tilePrimaryCta} onPress={onPay} activeOpacity={0.9}>
              <View style={styles.btnContent}>
                <Ionicons name="card-outline" size={18} color={styles._iconOnPrimary.color} />
                <Text style={styles.tilePrimaryCtaText}>{payLabel}</Text>
              </View>
            </TouchableOpacity>
          )}

          {canReview && (
            <TouchableOpacity style={styles.tileSuccessCta} onPress={onReview} activeOpacity={0.9}>
              <View style={styles.btnContent}>
                <Ionicons name="star-outline" size={18} color={styles._iconOnPrimary.color} />
                <Text style={styles.tileSuccessCtaText}>Giv anmeldelse</Text>
              </View>
            </TouchableOpacity>
          )}
        </>
      )}
    </TouchableOpacity>
  );
}
