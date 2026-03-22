// components/mechanics/requests/finishJob/FinishJobNotesScreen.js
import React, { useMemo, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Modal, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";

import styles, { finishJobColors } from "../../../../styles/mechanics/requests/finishJobStyles";
import { useFinishJob } from "./FinishJobContext";

export default function FinishJobNotesScreen() {
  const navigation = useNavigation();
  const { notes, setNotes, engineHours, setEngineHoursFromText, notesDone, saving } = useFinishJob();

  const [ehOpen, setEhOpen] = useState(false);
  const [ehDraft, setEhDraft] = useState(engineHours != null ? String(engineHours) : "");

  const badge = useMemo(() => (notesDone ? "Udfyldt" : "Mangler"), [notesDone]);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View style={styles.subScreen}>
        {/* Header */}
        <View style={styles.subHeader}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.subIconBtn} activeOpacity={0.9}>
            <Ionicons name="chevron-back" size={22} color={finishJobColors.text} />
          </TouchableOpacity>

          <View style={styles.fill}>
            <Text style={styles.subHeaderTitle}>Note</Text>
            <Text style={styles.subHeaderSub}>{badge}</Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.notesContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.notesHero}>
            <View style={styles.notesHeroIcon}>
              <Ionicons name="document-text-outline" size={18} color={finishJobColors.primary} />
            </View>
            <View style={styles.fill}>
              <Text style={styles.notesHeroTitle}>Arbejdsnote</Text>
              <Text style={styles.notesHeroSub}>
                Skriv klart hvad der er udført, så dokumentationen er tydelig i servicebogen.
              </Text>
            </View>
          </View>

          {/* Engine hours helper */}
          <View style={styles.inlineCard}>
            <View style={styles.inlineIconWrap}>
              <Ionicons name="speedometer-outline" size={16} color={finishJobColors.primary} />
            </View>
            <View style={styles.fill}>
              <Text style={styles.inlineTitle}>Motortimer</Text>
              <Text style={styles.inlineSub} numberOfLines={2}>
                Indsættes som en linje i noten (fx “Motortimer: 512.5”).
              </Text>
            </View>

            <TouchableOpacity
              style={styles.inlineBtn}
              onPress={() => setEhOpen(true)}
              activeOpacity={0.9}
              disabled={saving}
            >
              <Ionicons name="add" size={18} color={finishJobColors.primary} />
              <Text style={styles.inlineBtnText}>{engineHours != null ? "Redigér" : "Tilføj"}</Text>
            </TouchableOpacity>
          </View>

          {/* Note input */}
          <View style={styles.notesSectionCard}>
            <View style={styles.notesSectionTitleRow}>
              <View style={styles.notesSectionIcon}>
                <Ionicons name="create-outline" size={16} color={finishJobColors.primary} />
              </View>
              <Text style={styles.sectionTitle}>Arbejdsseddel (note)</Text>
            </View>
            <Text style={styles.sectionHint}>
              Skriv hvad du har lavet. Du kan skrive meget, men hold det gerne konkret.
            </Text>

            <TextInput
              style={[styles.input, styles.noteBig]}
              placeholder="Fx: Monteret ny laderegulator, opdateret sikringer, testet spænding…"
              multiline
              value={notes}
              onChangeText={setNotes}
              editable={!saving}
            />
          </View>
        </ScrollView>

        {/* Engine hours modal */}
        <Modal visible={ehOpen} animationType="fade" transparent onRequestClose={() => setEhOpen(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Motortimer</Text>
              <Text style={styles.modalSub}>Skriv fx 512.5 (vi indsætter/opfører linjen i noten).</Text>

              <TextInput
                style={[styles.input, styles.modalInputTop]}
                placeholder="Fx 512.5"
                keyboardType="decimal-pad"
                value={ehDraft}
                onChangeText={setEhDraft}
              />

              <View style={styles.modalRow}>
                <TouchableOpacity style={styles.modalGhost} onPress={() => setEhOpen(false)} activeOpacity={0.9}>
                  <Text style={styles.modalGhostText}>Annuller</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalPrimary}
                  onPress={() => {
                    setEngineHoursFromText(ehDraft);
                    setEhOpen(false);
                  }}
                  activeOpacity={0.9}
                >
                  <Text style={styles.modalPrimaryText}>Indsæt i note</Text>
                </TouchableOpacity>
              </View>

              {saving ? (
                <View style={styles.modalSavingRow}>
                  <ActivityIndicator />
                  <Text style={styles.modalSavingText}>Gemmer…</Text>
                </View>
              ) : null}
            </View>
          </View>
        </Modal>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
