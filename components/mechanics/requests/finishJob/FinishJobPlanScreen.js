import React, { useMemo } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";

import styles, { finishJobColors } from "../../../../styles/mechanics/requests/finishJobStyles";
import { useFinishJob } from "./FinishJobContext";
import { SERVICEBOOK_COMPONENT_OPTIONS } from "../../../../services/serviceBookService";

function normalizeDateInput(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const dottedMatch = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dottedMatch) {
    const [, day, month, year] = dottedMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  return raw;
}

export default function FinishJobPlanScreen() {
  const navigation = useNavigation();
  const {
    selectedServiceComponents,
    serviceComponents,
    toggleServiceComponent,
    nextDueDate,
    setNextDueDate,
    nextDueHours,
    setNextDueHours,
    recommendationNotes,
    setRecommendationNotes,
    servicePlanDone,
    saving,
  } = useFinishJob();

  const summary = useMemo(() => {
    if (!servicePlanDone) return "Valgfri, men anbefalet";

    const bits = [];
    if (selectedServiceComponents.length) bits.push(`${selectedServiceComponents.length} komponenter`);
    if (String(nextDueDate || "").trim()) bits.push("næste servicedato");
    if (String(nextDueHours || "").trim()) bits.push("næste motortimer");
    return bits.join(" • ");
  }, [nextDueDate, nextDueHours, selectedServiceComponents, servicePlanDone]);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View style={styles.subScreen}>
        <View style={styles.subHeader}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.subIconBtn} activeOpacity={0.9}>
            <Ionicons name="chevron-back" size={22} color={finishJobColors.text} />
          </TouchableOpacity>

          <View style={styles.fill}>
            <Text style={styles.subHeaderTitle}>Næste service</Text>
            <Text style={styles.subHeaderSub}>{summary}</Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.notesContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.notesHero}>
            <View style={styles.notesHeroIcon}>
              <Ionicons name="calendar-outline" size={18} color={finishJobColors.primary} />
            </View>
            <View style={styles.fill}>
              <Text style={styles.notesHeroTitle}>Gør servicebogen stærkere</Text>
              <Text style={styles.notesHeroSub}>
                Vælg hvilke komponenter du har arbejdet på, og anbefal næste service. Det giver bedre historik og
                fremtidige reminders.
              </Text>
            </View>
          </View>

          <View style={styles.notesSectionCard}>
            <View style={styles.notesSectionTitleRow}>
              <View style={styles.notesSectionIcon}>
                <Ionicons name="hardware-chip-outline" size={16} color={finishJobColors.primary} />
              </View>
              <Text style={styles.sectionTitle}>Komponenter</Text>
            </View>
            <Text style={styles.sectionHint}>
              Vælg de dele af båden, som denne servicepost skal tælle med i historikken for.
            </Text>

            <View style={styles.planChipGrid}>
              {SERVICEBOOK_COMPONENT_OPTIONS.map((option) => {
                const active = serviceComponents.includes(option.key);
                return (
                  <TouchableOpacity
                    key={option.key}
                    style={[styles.planChip, active && styles.planChipActive]}
                    onPress={() => toggleServiceComponent(option.key)}
                    activeOpacity={0.9}
                    disabled={saving}
                  >
                    <Text style={[styles.planChipText, active && styles.planChipTextActive]}>{option.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.notesSectionCard, styles.planSectionSpacing]}>
            <View style={styles.notesSectionTitleRow}>
              <View style={styles.notesSectionIcon}>
                <Ionicons name="alarm-outline" size={16} color={finishJobColors.primary} />
              </View>
              <Text style={styles.sectionTitle}>Anbefalet næste service</Text>
            </View>
            <Text style={styles.sectionHint}>
              Du kan udfylde en dato, motortimer eller begge dele. Vi bruger det i servicebogen og reminders.
            </Text>

            <View style={styles.grid2}>
              <TextInput
                style={styles.input}
                placeholder="Dato (YYYY-MM-DD eller DD-MM-YYYY)"
                value={nextDueDate}
                onChangeText={(value) => setNextDueDate(normalizeDateInput(value))}
                editable={!saving}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextInput
                style={styles.input}
                placeholder="Motortimer (fx 620)"
                value={nextDueHours}
                onChangeText={setNextDueHours}
                editable={!saving}
                keyboardType="numeric"
              />
            </View>

            <TextInput
              style={[styles.input, styles.planNoteInput]}
              placeholder="Fx: skift impeller og motorolie igen før sæsonstart eller ved 620 timer."
              value={recommendationNotes}
              onChangeText={setRecommendationNotes}
              editable={!saving}
              multiline
            />
          </View>

          <View style={styles.bottomGap26} />
        </ScrollView>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

