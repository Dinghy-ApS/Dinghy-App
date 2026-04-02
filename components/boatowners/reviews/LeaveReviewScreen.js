// components/boatowners/LeaveReviewScreen.js
import React, { useMemo, useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import {
  addProviderReview,
  getProviderReviewEligibility,
} from "../../../services/providersService";
import { markJobReviewed } from "../../../services/requestsService";
import { REVIEW_COMMENT_MAX_LENGTH } from "../../../lib/schemas/reviewSchema";
import styles, { colors } from "../../../styles/boatowners/profile/leaveReviewStyles";
import DinghyAlert from "../../../services/DinghyAlert";

function Star({ filled, onPress, size = 28 }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={styles.starTouch}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
    >
      <Text
        style={[
          styles.starIcon,
          { fontSize: size, color: filled ? colors.starFilled : colors.starEmpty },
        ]}
      >
        ★
      </Text>
    </TouchableOpacity>
  );
}

export default function LeaveReviewScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const { jobId, providerId, ownerId } = route.params || {};

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [eligibility, setEligibility] = useState(null);

  // Resolve ownerId (fallback to current supabase user)
  const [resolvedOwnerId, setResolvedOwnerId] = useState(ownerId || null);

  useEffect(() => {
    let alive = true;

    (async () => {
      if (resolvedOwnerId) return;
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!alive) return;
        setResolvedOwnerId(data?.user?.id || null);
      } catch {
        if (!alive) return;
        setResolvedOwnerId(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, [resolvedOwnerId]);

  useEffect(() => {
    if (!jobId || !providerId || !resolvedOwnerId) return;

    let alive = true;

    (async () => {
      try {
        setCheckingEligibility(true);
        const result = await getProviderReviewEligibility({
          jobId,
          providerId,
          ownerId: resolvedOwnerId,
        });
        if (!alive) return;
        setEligibility(result);
      } catch {
        if (!alive) return;
        setEligibility(null);
      } finally {
        if (alive) setCheckingEligibility(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [jobId, providerId, resolvedOwnerId]);

  const commentLength = comment.length;

  const valid = useMemo(() => {
    return !!(
      jobId &&
      providerId &&
      resolvedOwnerId &&
      rating >= 1 &&
      rating <= 5 &&
      !saving &&
      !checkingEligibility &&
      eligibility?.allowed !== false
    );
  }, [jobId, providerId, resolvedOwnerId, rating, saving, checkingEligibility, eligibility]);

  async function submit() {
    if (!valid) return;

    try {
      setSaving(true);

      const latestEligibility = await getProviderReviewEligibility({
        jobId,
        providerId,
        ownerId: resolvedOwnerId,
      });

      setEligibility(latestEligibility);

      if (!latestEligibility.allowed) {
        DinghyAlert.show("Kan ikke sende anmeldelse", latestEligibility.message, {
          type: "info",
        });
        return;
      }

      await addProviderReview({
        providerId,
        ownerId: resolvedOwnerId,
        jobId,
        rating,
        comment,
      });

      try {
        await markJobReviewed(jobId);
      } catch {
        // UI bruger review-rækker som sandhed, så status-opdatering er kun best effort.
      }

      setEligibility({
        ...latestEligibility,
        allowed: false,
        code: "already_reviewed",
        message: "Du har allerede anmeldt denne opgave.",
      });

      DinghyAlert.show("Tak for din anmeldelse", "Din anmeldelse er gemt.", { type: "success", onPress: () => navigation.goBack() });
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke gemme anmeldelse", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }

  // Basic param guard
  if (!jobId || !providerId) {
    return (
      <View style={[styles.root, { justifyContent: "center", alignItems: "center", padding: 16 }]}>
        <Text style={{ color: colors.text, fontWeight: "700" }}>Mangler jobId/providerId</Text>
        <Text style={{ color: colors.muted, marginTop: 8, textAlign: "center" }}>
          Gå tilbage og prøv igen fra listen.
        </Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 0}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Giv anmeldelse</Text>
        <Text style={styles.subtitle}>Vurder din oplevelse med mekanikeren efter den afsluttede og betalte opgave.</Text>

        {checkingEligibility ? (
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>Tjekker opgaven…</Text>
            <Text style={styles.infoText}>Vi bekræfter lige, at anmeldelsen kan sendes.</Text>
          </View>
        ) : eligibility?.allowed === false ? (
          <View style={[styles.infoBox, styles.infoBoxMuted]}>
            <Text style={styles.infoTitle}>Anmeldelse blokeret</Text>
            <Text style={styles.infoText}>{eligibility.message}</Text>
          </View>
        ) : (
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>Det bliver vist på mekanikerens profil</Text>
            <Text style={styles.infoText}>Din rating tæller med i gennemsnittet, og kommentaren er valgfri.</Text>
          </View>
        )}

        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((s) => (
            <Star key={s} filled={rating >= s} onPress={() => setRating(s)} />
          ))}
          <Text style={styles.ratingText}>{rating}/5</Text>
        </View>

        <Text style={styles.label}>Kommentar (valgfri)</Text>
        <TextInput
          style={styles.input}
          multiline
          placeholder="Skriv en kort kommentar…"
          placeholderTextColor={colors.muted}
          value={comment}
          onChangeText={setComment}
          maxLength={REVIEW_COMMENT_MAX_LENGTH}
        />
        <View style={styles.counterRow}>
          <Text style={styles.counterText}>{commentLength}/{REVIEW_COMMENT_MAX_LENGTH}</Text>
        </View>

        <TouchableOpacity
          disabled={!valid}
          onPress={submit}
          style={[
            styles.button,
            { backgroundColor: valid ? colors.primary : colors.primaryDisabled },
          ]}
        >
          <Text style={styles.buttonText}>{saving ? "Gemmer…" : "Gem anmeldelse"}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
