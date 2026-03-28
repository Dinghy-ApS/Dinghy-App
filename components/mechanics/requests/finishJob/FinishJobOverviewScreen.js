// components/mechanics/requests/finishJob/FinishJobOverviewScreen.js
import React, { useMemo } from "react";
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from "react-native";
import DinghyAlert from "../../../../services/DinghyAlert";
import { friendlyError } from "../../../../utils/errorMessages";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";

import styles, { finishJobColors } from "../../../../styles/mechanics/requests/finishJobStyles";
import { StyleSheet } from "react-native";

const overviewLocalStyles = StyleSheet.create({
  paymentWarning: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    backgroundColor: "#FEF9C3",
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  paymentWarningText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#854D0E",
    lineHeight: 18,
  },
});
import { useFinishJob } from "./FinishJobContext";
import ScreenLoader from "../../../shared/ScreenLoader";

function StepCard({ icon, title, subtitle, done, onPress, optional = false }) {
  return (
    <TouchableOpacity style={styles.stepCard} activeOpacity={0.9} onPress={onPress}>
      <View style={styles.stepLeft}>
        <View style={styles.stepIcon}>
          <Ionicons name={icon} size={18} color={finishJobColors.text} />
        </View>
        <View style={styles.fill}>
          <Text style={styles.stepTitle}>{title}</Text>
          <Text style={styles.stepSub} numberOfLines={2}>{subtitle}</Text>
        </View>
      </View>

      <View style={styles.stepRight}>
        {done ? (
          <Ionicons name="checkmark-circle" size={20} color={finishJobColors.success} />
        ) : optional ? (
          <View style={styles.stepOptionalPill}>
            <Text style={styles.stepOptionalText}>Valgfri</Text>
          </View>
        ) : (
          <View style={styles.stepWarnPill}>
            <Text style={styles.stepWarnText}>Mangler</Text>
          </View>
        )}
        <Ionicons name="chevron-forward" size={18} color={finishJobColors.chevron} />
      </View>
    </TouchableOpacity>
  );
}

export default function FinishJobOverviewScreen() {
  const navigation = useNavigation();
  const rootNav = navigation.getParent?.();

  const {
    loading,
    saving,
    jobRaw,
    title,
    boatName,
    notes,
    normalizedMaterials,
    media,
    notesDone,
    materialsDone,
    mediaDone,
    servicePlanDone,
    selectedServiceComponents,
    nextDueDate,
    nextDueHours,
    allDone,
    submit,
  } = useFinishJob();

  const progress = useMemo(() => {
    const steps = [notesDone, materialsDone, mediaDone];
    const done = steps.filter(Boolean).length;
    return { done, total: steps.length };
  }, [notesDone, materialsDone, mediaDone]);

  if (loading) {
    return <ScreenLoader message="Forbereder afslutning…" />;
  }

  if (!jobRaw) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundTitle}>Ikke fundet</Text>
        <Text style={styles.notFoundText}>Gå tilbage og prøv igen.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => rootNav?.goBack?.()} activeOpacity={0.9}>
          <Text style={styles.backBtnText}>Tilbage</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const onFinish = async () => {
    try {
      const result = await submit();
      DinghyAlert.show(
        "Opgave afsluttet",
        "Godt arbejde! Bådejeren bliver nu bedt om at gennemføre betalingen.",
        { type: "success", onPress: () => rootNav?.goBack?.() }
      );
      return result?.entryId || null;
    } catch (e) {
      DinghyAlert.show("Noget gik galt", friendlyError(e, "Udfyld alle trin før du afslutter."), { type: "danger" });
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => rootNav?.goBack?.()} style={styles.iconBtn} activeOpacity={0.9}>
            <Ionicons name="chevron-back" size={22} color={finishJobColors.text} />
          </TouchableOpacity>

          <View style={styles.fill}>
            <Text style={styles.headerTitle} numberOfLines={1}>Dokumentér & afslut</Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {title}{!!boatName ? ` • ${boatName}` : ""}
            </Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>

        <ScrollView style={styles.fill} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Info card */}
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Text style={styles.infoTitle}>Afslutningskrav</Text>

              <View style={[styles.badge, allDone ? styles.badgeOk : styles.badgeWarn]}>
                <Text style={[styles.badgeText, allDone ? styles.badgeOkText : styles.badgeWarnText]}>
                  {allDone ? "Klar" : "Mangler"}
                </Text>
              </View>
            </View>

            <Text style={styles.infoText}>
              Udfyld alle trin nedenfor. Når alle trin er udfyldt, kan du gemme i servicebogen.
            </Text>

            <Text style={styles.progressText}>
              {progress.done}/{progress.total} trin færdige
            </Text>
          </View>

          {/* Betalings-advarsel */}
          <View style={overviewLocalStyles.paymentWarning}>
            <Ionicons name="warning-outline" size={16} color="#854D0E" style={{ marginTop: 1, flexShrink: 0 }} />
            <Text style={overviewLocalStyles.paymentWarningText}>
              Husk at uploade dokumentation — betaling holdes indtil det er gjort
            </Text>
          </View>

          <View style={styles.sectionMt14}>
            <StepCard
              icon="document-text-outline"
              title="Note (arbejdsseddel)"
              subtitle={notesDone ? "Udfyldt" : "Skriv hvad der er lavet (motortimer kan indsættes i noten)."}
              done={notesDone}
              onPress={() => navigation.navigate("FinishJobNotes")}
            />

            <StepCard
              icon="construct-outline"
              title="Materialer"
              subtitle={
                materialsDone
                  ? `${normalizedMaterials.length} materiale(r) tilføjet`
                  : "Tilføj de materialer du har brugt"
              }
              done={materialsDone}
              onPress={() => navigation.navigate("FinishJobMaterials")}
            />

            <StepCard
              icon="images-outline"
              title="Dokumentation"
              subtitle={mediaDone ? `${media.length} fil(er) tilføjet` : "Tilføj billeder/videoer (før/efter/kvittering)"}
              done={mediaDone}
              onPress={() => navigation.navigate("FinishJobMedia")}
            />

            <StepCard
              icon="calendar-outline"
              title="Næste service & komponenter"
              subtitle={
                servicePlanDone
                  ? [
                      selectedServiceComponents.length ? `${selectedServiceComponents.length} komponenter` : null,
                      nextDueDate ? "næste servicedato" : null,
                      nextDueHours ? "næste motortimer" : null,
                    ]
                      .filter(Boolean)
                      .join(" • ")
                  : "Anbefalet: hjælp bådejeren med næste service og komponenthistorik"
              }
              done={servicePlanDone}
              optional
              onPress={() => navigation.navigate("FinishJobPlan")}
            />
          </View>

          <View style={styles.bottomGap26} />
        </ScrollView>

        {/* Sticky CTA */}
        <View style={styles.bottomBar}>
          <View style={styles.fill}>
            <Text style={styles.bottomTitle}>Gem i servicebogen</Text>
            <Text style={styles.bottomSub} numberOfLines={1}>
              {allDone ? "Klar til afslutning" : "Udfyld alle trin (note, materialer og dokumentation)"}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.ctaBtn, (!allDone || saving) && styles.ctaBtnDisabled]}
            onPress={onFinish}
            disabled={!allDone || saving}
            activeOpacity={0.9}
          >
            {saving ? <ActivityIndicator color={finishJobColors.white} /> : <Text style={styles.ctaBtnText}>Gem & afslut</Text>}
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
