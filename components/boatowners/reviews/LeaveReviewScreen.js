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
import { addProviderReview } from "../../../services/providersService";
import {
  markJobReviewed,
  getServiceRequest,
  hasReviewForJob,
} from "../../../services/requestsService";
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

  const valid = useMemo(() => {
    return !!(
      jobId &&
      providerId &&
      resolvedOwnerId &&
      rating >= 1 &&
      rating <= 5 &&
      !saving
    );
  }, [jobId, providerId, resolvedOwnerId, rating, saving]);

  async function submit() {
    if (!valid) return;

    try {
      setSaving(true);

      // 1) Stop hvis anmeldelse allerede findes (hurtig guard)
      const exists = await hasReviewForJob(jobId);
      if (exists) {
        DinghyAlert.show("Allerede anmeldt", "Du har allerede anmeldt denne opgave.", { type: "info", onPress: () => navigation.goBack() });
        return;
      }

      // 2) Sanity-check: job status + provider match
      const job = await getServiceRequest(jobId);
      const s = String(job?.status || "").toLowerCase();

      const acceptedProvider =
        job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;

      const ok =
        job &&
        (s === "completed" || s === "paid" || s === "reviewed") &&
        acceptedProvider === providerId;

      if (!ok) {
        DinghyAlert.show("Ikke klar til anmeldelse", "Opgaven er ikke afsluttet/betalt, eller mekaniker matcher ikke.", { type: "info" });
        return;
      }

      // 3) Double-check lige inden insert (race condition)
      const exists2 = await hasReviewForJob(jobId);
      if (exists2) {
        DinghyAlert.show("Allerede anmeldt", "Du har allerede anmeldt denne opgave.", { type: "info", onPress: () => navigation.goBack() });
        return;
      }

      // 4) Insert review
      await addProviderReview({
        providerId,
        ownerId: resolvedOwnerId,
        jobId,
        rating,
        comment,
      });

      // 5) Valgfrit: prøv at sætte status='reviewed' (ignore hvis RLS)
      try {
        await markJobReviewed(jobId);
      } catch {
        // ignore: UI bruger reviews-join som sandhed i historik
      }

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
        <Text style={styles.subtitle}>Vurder din oplevelse med mekanikeren.</Text>

        {/* Stjerner */}
        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((s) => (
            <Star key={s} filled={rating >= s} onPress={() => setRating(s)} />
          ))}
          <Text style={styles.ratingText}>{rating}/5</Text>
        </View>

        {/* Kommentar */}
        <Text style={styles.label}>Kommentar (valgfri)</Text>
        <TextInput
          style={styles.input}
          multiline
          placeholder="Skriv en kort kommentar…"
          placeholderTextColor={colors.muted}
          value={comment}
          onChangeText={setComment}
        />

        {/* Gem */}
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
