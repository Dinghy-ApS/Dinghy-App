import React, { useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, ScrollView, StatusBar, StyleSheet } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import useJobStatusData from "./useJobStatusData";
import styles from "../../../../styles/shared/requests/jobStatusStyles";
import DinghyAlert from "../../../../services/DinghyAlert";

import { normalizeServiceRequest, formatDateTimeDa, formatRelativeTimeDa, moneyOrNull, DKK } from "../../../../services/requestsService";
import { getReviewEligibilityFromJob } from "../../../../lib/reviews/reviewRules";
import ScreenLoader from "../../ScreenLoader";

/* ---------- helpers ---------- */

function getProviderId(job) {
  return job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;
}

function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["open", "åben", "aben", "aaben"].includes(s)) return "open";
  if (["assigned", "accepted", "booked", "tildelt"].includes(s)) return "assigned";
  if (["in_progress", "in-progress", "i_gang", "i-gang", "igang"].includes(s)) return "in_progress";
  if (["completed", "afsluttet"].includes(s)) return "completed";
  if (["paid", "betalt"].includes(s)) return "paid";
  if (["reviewed", "anmeldt"].includes(s)) return "reviewed";
  if (["deleted", "slettet"].includes(s)) return "deleted";
  if (["cancelled", "canceled", "annulleret"].includes(s)) return "cancelled";
  return "open";
}

function pickTsLabel(v) {
  if (!v) return "";
  try {
    return formatDateTimeDa(v);
  } catch {
    return "";
  }
}

/**
 * ✅ Robust status-derivation:
 * - Bruger jobRaw *eller* job (normaliseret) som fallback
 * - Timestamps kan overrule status hvis den er out-of-sync
 * - Hvis status står til "paid", så er den paid selv om paidAt mangler
 */
function deriveStatusSlug({
  rawStatus,
  reviewed,
  paidAt,
  paymentSucceededAt,
  completedAt,
  startedAt,
  acceptedAt,
  providerId,
}) {
  const base = normalizeStatus(rawStatus);

  if (base === "cancelled") return "cancelled";
  // reviewed "vinder" altid
  if (reviewed || base === "reviewed") return "reviewed";

  // paid kan komme enten fra timestamp ELLER status-string
  if (paidAt || paymentSucceededAt || base === "paid") return "paid";

  if (completedAt || base === "completed") return "completed";
  if (startedAt || base === "in_progress") return "in_progress";
  if (acceptedAt || providerId || base === "assigned") return "assigned";

  return base || "open";
}

function StatusPill({ statusSlug }) {
  const s = normalizeStatus(statusSlug);

  let label = "Åben";
  let tone = "open";

  if (s === "reviewed") {
    label = "Anmeldt";
    tone = "reviewed";
  } else if (s === "cancelled") {
    label = "Annulleret";
    tone = "cancelled";
  } else if (s === "paid") {
    label = "Betalt";
    tone = "paid";
  } else if (s === "completed") {
    label = "Afsluttet";
    tone = "completed";
  } else if (s === "in_progress") {
    label = "I gang";
    tone = "in_progress";
  } else if (s === "assigned") {
    label = "Tildelt";
    tone = "assigned";
  }

  return (
    <View style={[styles.pill, styles[`pill_${tone}`]]}>
      <View style={[styles.pillDot, styles[`pillDot_${tone}`]]} />
      <Text style={[styles.pillText, styles[`pillText_${tone}`]]}>{label}</Text>
    </View>
  );
}

export default function JobStatusScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  const jobId = route?.params?.jobId;
  const viewAs = route?.params?.viewAs || "owner";

  const { catalogMap, jobRaw, reviewed, loading } = useJobStatusData(jobId);

  const job = useMemo(() => normalizeServiceRequest(jobRaw, catalogMap), [jobRaw, catalogMap]);

  // ✅ SUPER VIGTIGT: brug jobRaw ELLER job som fallback (det var buggen)
  const rawStatus = useMemo(() => jobRaw?.status ?? job?.status ?? null, [jobRaw?.status, job?.status]);

  const providerId = useMemo(() => getProviderId(jobRaw) ?? getProviderId(job), [jobRaw, job]);

  const acceptedAt = useMemo(
    () => jobRaw?.accepted_at ?? jobRaw?.acceptedAt ?? job?.accepted_at ?? job?.acceptedAt ?? null,
    [jobRaw, job]
  );
  const startedAt = useMemo(
    () => jobRaw?.started_at ?? jobRaw?.startedAt ?? job?.started_at ?? job?.startedAt ?? null,
    [jobRaw, job]
  );
  const completedAt = useMemo(
    () => jobRaw?.completed_at ?? jobRaw?.completedAt ?? job?.completed_at ?? job?.completedAt ?? null,
    [jobRaw, job]
  );

  const paidAt = useMemo(
    () => jobRaw?.paid_at ?? jobRaw?.paidAt ?? job?.paid_at ?? job?.paidAt ?? null,
    [jobRaw, job]
  );

  const paymentSucceededAt = useMemo(
    () =>
      jobRaw?.payment?.succeededAt ??
      jobRaw?.payment?.succeeded_at ??
      job?.payment?.succeededAt ??
      job?.payment?.succeeded_at ??
      null,
    [jobRaw, job]
  );

  const statusSlug = useMemo(() => {
    return deriveStatusSlug({
      rawStatus,
      reviewed,
      paidAt,
      paymentSucceededAt,
      completedAt,
      startedAt,
      acceptedAt,
      providerId,
    });
  }, [rawStatus, reviewed, paidAt, paymentSucceededAt, completedAt, startedAt, acceptedAt, providerId]);

  const isPaid = useMemo(() => ["paid", "reviewed"].includes(statusSlug), [statusSlug]);
  const isReviewed = useMemo(() => statusSlug === "reviewed", [statusSlug]);
  const isCompleted = useMemo(() => ["completed", "paid", "reviewed"].includes(statusSlug), [statusSlug]);
  const isCancelled = useMemo(() => statusSlug === "cancelled", [statusSlug]);

  const documentationLocked = useMemo(
    () => Boolean(jobRaw?.documentation_locked ?? true),
    [jobRaw?.documentation_locked]
  );

  const title = job?.service_name || job?.title || "Opgave";
  const createdLabel = formatRelativeTimeDa(jobRaw?.created_at ?? job?.created_at);
  const winterStorage = useMemo(() => job?.winterStorage || null, [job?.winterStorage]);

  const acceptedPrice = moneyOrNull(jobRaw?.accepted_price ?? job?.accepted_price);
  const budget = moneyOrNull(jobRaw?.budget ?? job?.budget);
  const amountToPay = acceptedPrice ?? budget ?? null;

  const ownerId = jobRaw?.owner_id ?? job?.owner_id ?? null;
  const reviewEligibility = useMemo(
    () =>
      getReviewEligibilityFromJob(jobRaw || job, {
        ownerId,
        providerId,
        hasExistingReview: reviewed,
      }),
    [jobRaw, job, ownerId, providerId, reviewed]
  );

  // ✅ Permissions for knapper i status
  const canPay = useMemo(() => viewAs === "owner" && isCompleted && !isPaid, [viewAs, isCompleted, isPaid]);
  const canReview = useMemo(
    () => viewAs === "owner" && reviewEligibility.allowed,
    [viewAs, reviewEligibility.allowed]
  );
  const canChat = useMemo(() => Boolean(providerId && ownerId) && !isReviewed, [providerId, ownerId, isReviewed]);

  const onBack = useCallback(() => navigation.goBack(), [navigation]);

  const openChat = useCallback(() => {
    if (!canChat) {
      return DinghyAlert.show(
        "Chat ikke tilgængelig",
        isReviewed
          ? "Opgaven er afsluttet og anmeldt, så chatten er lukket."
          : "Chatten bliver tilgængelig når opgaven er tildelt.",
        { type: "info" }
      );
    }

    const otherName = viewAs === "owner" ? "Mekaniker" : "Bådejer";
    navigation.navigate("Chat", { jobId, ownerId, providerId, otherName });
  }, [navigation, canChat, isReviewed, viewAs, jobId, ownerId, providerId]);

  const openBids = useCallback(() => {
    navigation.navigate("JobDetail", { jobId, viewAs, focus: "bids" });
  }, [navigation, jobId, viewAs]);

  const goToPayment = useCallback(() => {
    if (isPaid) {
      return DinghyAlert.show("Allerede betalt", "Denne opgave er allerede betalt.", { type: "info" });
    }
    if (!isCompleted) {
      return DinghyAlert.show("Ikke klar", "Opgaven skal afsluttes før du kan betale.", { type: "info" });
    }

    if (!providerId || !Number.isFinite(Number(amountToPay)) || Number(amountToPay) <= 0) {
      return DinghyAlert.show("Manglende info", "Betaling kan ikke åbnes – mangler pris eller mekaniker.", { type: "danger" });
    }

    navigation.navigate("OwnerCheckout", {
      jobId,
      providerId,
      amount: Number(amountToPay),
      ownerId,
    });
  }, [navigation, isPaid, isCompleted, providerId, amountToPay, jobId, ownerId]);

  const goToReview = useCallback(() => {
    if (!reviewEligibility.allowed) {
      return DinghyAlert.show(
        "Ikke klar",
        reviewEligibility.message || "Du kan ikke anmelde denne opgave endnu.",
        { type: "info" }
      );
    }

    navigation.navigate("LeaveReview", { jobId, providerId, ownerId });
  }, [navigation, reviewEligibility, providerId, ownerId, jobId]);

  const goToHistory = useCallback(() => navigation.navigate("OwnerHistory"), [navigation]);
  const goToProviderHistory = useCallback(
    () => navigation.navigate("ProviderCompletedJobs"),
    [navigation]
  );
  const goToServiceBook = useCallback(() => navigation.navigate("OwnerServiceBookHome"), [navigation]);

  const steps = useMemo(() => {
    const isOpenPhase = statusSlug === "open";
    const hasAssigned = ["assigned", "in_progress", "completed", "paid", "reviewed"].includes(statusSlug);
    const hasStarted = ["in_progress", "completed", "paid", "reviewed"].includes(statusSlug);

    const createdTs = pickTsLabel(jobRaw?.created_at ?? job?.created_at);
    const acceptedTs = pickTsLabel(acceptedAt);
    const startedTs = pickTsLabel(startedAt);
    const completedTs = pickTsLabel(completedAt);
    const paidTs = pickTsLabel(paidAt || paymentSucceededAt);
    const cancelledTs = pickTsLabel(jobRaw?.cancelled_at ?? job?.cancelled_at);

    if (isCancelled) {
      const actorRole = String(jobRaw?.cancellation_actor_role ?? job?.cancellation_actor_role ?? "").trim();
      const requiresReview = (jobRaw?.cancellation_requires_review ?? job?.cancellation_requires_review) === true;
      const feeMinor = Number(jobRaw?.cancellation_fee_minor ?? job?.cancellation_fee_minor ?? 0) || 0;
      const feeLabel =
        feeMinor > 0
          ? `${new Intl.NumberFormat("da-DK").format(Math.round(feeMinor / 100))} kr.`
          : null;

      return [
        {
          key: "cancelled",
          title: "Opgaven er annulleret",
          subtitle:
            actorRole === "provider"
              ? requiresReview
                ? "Mekanikeren har annulleret opgaven, og Dinghy gennemgår nu sagen manuelt."
                : "Mekanikeren har annulleret opgaven. Du bliver ikke opkrævet."
              : requiresReview
              ? "Din annullering er registreret og kræver manuel behandling."
              : feeLabel
              ? `Din annullering er registreret med et Dinghy-gebyr på ${feeLabel}.`
              : "Din annullering er registreret hos Dinghy.",
          ts: cancelledTs,
          state: "current",
          icon: "close-circle-outline",
          action: canChat ? { label: "Åbn chat", onPress: openChat, visible: true } : { visible: false },
        },
      ];
    }

    if (winterStorage) {
      const workflowOrder = [
        {
          key: "created",
          title: "Oprettet",
          subtitle: "Aftalen er oprettet og venter på næste planlægningsskridt.",
          icon: "clipboard-outline",
          ts: createdTs,
        },
        {
          key: "awaiting_scheduling",
          title: "Afventer planlægning",
          subtitle: "Tid og praktiske detaljer for indlevering skal koordineres.",
          icon: "calendar-outline",
        },
        {
          key: "planned_for_intake",
          title: "Planlagt til indlevering",
          subtitle: "Indlevering eller afhentning er planlagt.",
          icon: "time-outline",
        },
        {
          key: "received",
          title: "Modtaget",
          subtitle: "Båden er modtaget hos vinteropbevaringen.",
          icon: "download-outline",
        },
        {
          key: "in_storage",
          title: "I opbevaring",
          subtitle: "Båden står nu i opbevaring for sæsonen.",
          icon: "home-outline",
        },
        {
          key: "under_service",
          title: "Under service/reparation",
          subtitle: "Service eller reparationer udføres under opholdet.",
          icon: "construct-outline",
        },
        {
          key: "ready_for_season",
          title: "Klar til sæson",
          subtitle: "Båden er klar til forår, søsætning eller næste skridt.",
          icon: "sunny-outline",
        },
        {
          key: "ready_for_handover",
          title: "Klar til afhentning/levering",
          subtitle: "Returlevering eller afhentning kan nu gennemføres.",
          icon: "log-out-outline",
        },
        {
          key: "completed",
          title: "Afsluttet",
          subtitle: "Vinteropbevaringen er afsluttet.",
          icon: "checkmark-done-outline",
          ts: completedTs,
        },
      ];

      const workflowIndex = Math.max(
        0,
        workflowOrder.findIndex((step) => step.key === winterStorage.workflowStatus)
      );
      const resolvedWorkflowIndex = workflowIndex >= 0 ? workflowIndex : 0;

      const winterSteps = workflowOrder.map((step, index) => {
        const state =
          index < resolvedWorkflowIndex
            ? "done"
            : index === resolvedWorkflowIndex
            ? "current"
            : "locked";

        return {
          ...step,
          state,
          action:
            canChat && index === resolvedWorkflowIndex && index >= 1
              ? { label: "Åbn chat", onPress: openChat, visible: true }
              : { visible: false },
        };
      });

      if (viewAs === "provider") {
        winterSteps.push(
          {
            key: "payment",
            title: isPaid ? "Betaling modtaget" : "Afventer betaling",
            subtitle: isPaid
              ? "Betalingen fra bådejeren er gennemført."
              : "Betaling håndteres, når opbevaringsforløbet er afsluttet.",
            ts: paidTs,
            state: isPaid ? "done" : statusSlug === "completed" || statusSlug === "paid" || statusSlug === "reviewed" ? "current" : "locked",
            icon: "card-outline",
          },
          {
            key: "history",
            title: "Afsluttede opgaver",
            subtitle: "Du kan finde opgaven under Profil → Færdige opgaver.",
            ts: "",
            state: isCompleted ? "done" : "locked",
            icon: "list-outline",
            action: isCompleted
              ? { label: "Se færdige opgaver", onPress: goToProviderHistory, visible: true }
              : { visible: false },
          }
        );

        return winterSteps;
      }

      winterSteps.push(
        {
          key: "payment",
          title: isPaid ? "Betalt" : "Klar til betaling",
          subtitle: isPaid
            ? "Betalingen er gennemført."
            : "Når du betaler, kan sæsonforløbet afsluttes helt.",
          ts: paidTs,
          state: isPaid ? "done" : isCompleted ? "current" : "locked",
          icon: "card-outline",
          action: canPay ? { label: "Betal nu", onPress: goToPayment, visible: true } : { visible: false },
        },
        {
          key: "review",
          title: isReviewed ? "Anmeldt" : "Klar til anmeldelse",
          subtitle: isReviewed
            ? "Tak for din anmeldelse."
            : "Når forløbet er betalt, kan du anmelde samarbejdet.",
          ts: "",
          state: isReviewed ? "done" : isPaid ? "current" : "locked",
          icon: "star-outline",
          action: canReview ? { label: "Giv anmeldelse", onPress: goToReview, visible: true } : { visible: false },
        },
        {
          key: "history",
          title: "Afsluttede opgaver",
          subtitle: "Du kan finde denne opgave under Profil → Afsluttede opgaver.",
          ts: "",
          state: isCompleted ? "done" : "locked",
          icon: "list-outline",
          action: isCompleted
            ? { label: "Se afsluttede opgaver", onPress: goToHistory, visible: true }
            : { visible: false },
        }
      );

      return winterSteps;
    }

    const openSubtitle = isOpenPhase
      ? "Mekanikere kan nu byde. Du kan sammenligne bud og vælge den bedste."
      : hasAssigned
      ? "Budfasen er afsluttet – du har valgt en mekaniker."
      : "Budfasen starter, når opgaven er åbnet for bud.";

    if (viewAs === "provider") {
      return [
        {
          key: "created",
          title: "Opgaven er oprettet",
          subtitle: "Opgaven er oprettet af bådejeren og klar til bud.",
          ts: createdTs,
          state: "done",
          icon: "checkmark-circle-outline",
        },
        {
          key: "open",
          title: "Åben for bud",
          subtitle: isOpenPhase
            ? "Du kan afgive eller opdatere dit bud, mens opgaven er åben."
            : "Budfasen er lukket, og der er valgt en mekaniker.",
          ts: isOpenPhase ? createdTs : "",
          state: isOpenPhase ? "current" : "done",
          icon: "pricetag-outline",
        },
        {
          key: "assigned",
          title: "Mekaniker valgt",
          subtitle: "Når du er valgt, kan du koordinere med bådejeren i chatten.",
          ts: acceptedTs,
          state: hasAssigned ? (statusSlug === "assigned" ? "current" : "done") : "locked",
          icon: "person-outline",
          action: canChat ? { label: "Åbn chat", onPress: openChat, visible: true } : { visible: false },
        },
        {
          key: "in_progress",
          title: "Arbejdet er i gang",
          subtitle: "Marker opgaven som startet, når du påbegynder arbejdet.",
          ts: startedTs,
          state: hasStarted ? (statusSlug === "in_progress" ? "current" : "done") : "locked",
          icon: "play-outline",
        },
        {
          key: "completed",
          title: "Afsluttet & dokumenteret",
          subtitle: "Når du afslutter, gemmes dokumentationen og opgaven går videre til betaling.",
          ts: completedTs,
          state: isCompleted ? (statusSlug === "completed" ? "current" : "done") : "locked",
          icon: "checkmark-done-outline",
        },
        {
          key: "payment",
          title: isPaid ? "Betaling modtaget" : "Afventer betaling",
          subtitle: isPaid
            ? "Betalingen fra bådejeren er gennemført."
            : "Bådejeren skal gennemføre betaling, før opgaven er helt afsluttet.",
          ts: paidTs,
          state: isPaid ? "done" : isCompleted ? "current" : "locked",
          icon: "card-outline",
        },
        {
          key: "review",
          title: isReviewed ? "Anmeldt" : "Afventer anmeldelse",
          subtitle: isReviewed
            ? "Bådejeren har anmeldt opgaven."
            : "Efter betaling kan bådejeren give en anmeldelse.",
          ts: "",
          state: isReviewed ? "done" : isPaid ? "current" : "locked",
          icon: "star-outline",
        },
        {
          key: "history",
          title: "Afsluttede opgaver",
          subtitle: "Du kan finde opgaven under Profil → Færdige opgaver.",
          ts: "",
          state: isCompleted ? "done" : "locked",
          icon: "list-outline",
          action: isCompleted
            ? { label: "Se færdige opgaver", onPress: goToProviderHistory, visible: true }
            : { visible: false },
        },
      ];
    }

    return [
      {
        key: "created",
        title: "Opgaven er oprettet",
        subtitle: "Vi har modtaget din opgave og viser den til relevante mekanikere.",
        ts: createdTs,
        state: "done",
        icon: "checkmark-circle-outline",
      },
      {
        key: "open",
        title: "Åben for bud",
        subtitle: openSubtitle,
        ts: isOpenPhase ? createdTs : "",
        state: isOpenPhase ? "current" : "done",
        icon: "pricetag-outline",
        action:
          viewAs === "owner" && isOpenPhase
            ? { label: "Se bud", onPress: openBids, visible: true }
            : { visible: false },
      },
      {
        key: "assigned",
        title: "Tildelt mekaniker",
        subtitle: "Du har valgt en mekaniker – nu kan I koordinere detaljer i chatten.",
        ts: acceptedTs,
        state: hasAssigned ? (statusSlug === "assigned" ? "current" : "done") : "locked",
        icon: "person-outline",
        action: canChat ? { label: "Åbn chat", onPress: openChat, visible: true } : { visible: false },
      },
      {
        key: "in_progress",
        title: "I gang",
        subtitle: "Mekanikeren har markeret, at arbejdet er startet.",
        ts: startedTs,
        state: hasStarted ? (statusSlug === "in_progress" ? "current" : "done") : "locked",
        icon: "play-outline",
      },
      {
        key: "completed",
        title: "Afsluttet & dokumenteret",
        subtitle: isCompleted && documentationLocked
          ? "Betaling frigiver dokumentation og servicebogen."
          : "Opgaven er afsluttet. Dokumentation bliver gemt i din digitale servicebog.",
        ts: completedTs,
        state: isCompleted ? (statusSlug === "completed" ? "current" : "done") : "locked",
        icon: "checkmark-done-outline",
        action: isCompleted && !documentationLocked ? { label: "Åbn digital servicebog", onPress: goToServiceBook, visible: true } : { visible: false },
        docLocked: isCompleted && documentationLocked,
      },
      {
        key: "payment",
        title: isPaid ? "Betalt" : "Klar til betaling",
        subtitle: isPaid
          ? "Betalingen er gennemført."
          : "Når du betaler, låses dokumentation og næste service kan planlægges.",
        ts: paidTs,
        state: isPaid ? "done" : isCompleted ? "current" : "locked",
        icon: "card-outline",
        action:
          canPay
            ? { label: `Betal nu`, onPress: goToPayment, visible: true }
            : { visible: false },
      },
      {
        key: "review",
        title: isReviewed ? "Anmeldt" : "Klar til anmeldelse",
        subtitle: isReviewed
          ? "Tak! Din anmeldelse hjælper andre bådejere."
          : "Giv en kort anmeldelse af mekanikeren – det tager under et minut.",
        ts: "",
        state: isReviewed ? "done" : isPaid ? "current" : "locked",
        icon: "star-outline",
        action: canReview ? { label: "Giv anmeldelse", onPress: goToReview, visible: true } : { visible: false },
      },
      {
        key: "history",
        title: "Afsluttede opgaver",
        subtitle: "Du kan finde denne opgave under Profil → Afsluttede opgaver.",
        ts: "",
        state: isCompleted ? "done" : "locked",
        icon: "list-outline",
        action: isCompleted ? { label: "Se afsluttede opgaver", onPress: goToHistory, visible: true } : { visible: false },
      },
    ];
  }, [
    statusSlug,
    jobRaw,
    job,
    acceptedAt,
    startedAt,
    completedAt,
    paidAt,
    paymentSucceededAt,
    isPaid,
    isReviewed,
    isCompleted,
    isCancelled,
    documentationLocked,
    amountToPay,
    viewAs,
    canChat,
    canPay,
    canReview,
    openBids,
    openChat,
    goToPayment,
    goToReview,
    goToHistory,
    goToProviderHistory,
    goToServiceBook,
    winterStorage,
  ]);

  if (loading) {
    return <ScreenLoader message="Henter status…" />;
  }

  if (!jobRaw && !job) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundTitle}>Ikke fundet</Text>
        <Text style={styles.notFoundText}>Prøv at gå tilbage.</Text>
        <TouchableOpacity onPress={onBack} style={[styles.primaryBtn, styles.mt14]}>
          <Text style={styles.primaryBtnText}>Tilbage</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar translucent barStyle="dark-content" backgroundColor="transparent" />

      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.circleBtn} activeOpacity={0.9}>
          <Ionicons name="arrow-back" size={18} color={styles._iconText.color} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Status</Text>

        <View style={styles.headerRight}>
          <StatusPill statusSlug={statusSlug} />
        </View>
      </View>

      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.cardTop}>
          <View style={styles.cardTopRow}>
            <View style={styles.cardTopIcon}>
              <Ionicons name="clipboard-outline" size={20} color="#0A84FF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={2}>{title}</Text>
              {!!createdLabel && (
                <Text style={styles.subtle}>Oprettet for {createdLabel}</Text>
              )}
            </View>
          </View>
          <View style={styles.cardTopDivider} />
          <Text style={styles.progressText}>
            {viewAs === "provider"
              ? "Følg opgaven fra budfase til betaling og anmeldelse."
              : "Opgaven bevæger sig automatisk fremad, når du og mekanikeren handler."}
          </Text>
        </View>

        {!!winterStorage && (
          <View style={styles.noteCard}>
            <Ionicons name="snow-outline" size={18} color={styles._iconPrimary.color} />
            <Text style={styles.noteText}>
              Vinteropbevaring: {winterStorage.workflowStatusLabel}. {winterStorage.storageTypeLabel}.
              {" "}
              {winterStorage.logistics.intakeMethodLabel} / {winterStorage.logistics.returnMethodLabel}.
              {winterStorage.pricing.totalEstimate != null
                ? ` Estimat ${DKK(winterStorage.pricing.totalEstimate)}.`
                : ""}
            </Text>
          </View>
        )}

        <View style={styles.timeline}>
          {steps.map((s, idx) => {
            const isLast = idx === steps.length - 1;

            return (
              <View key={s.key} style={styles.stepRow}>
                <View style={styles.stepLeft}>
                  <View
                    style={[
                      styles.stepDot,
                      s.state === "done" && styles.stepDotDone,
                      s.state === "current" && styles.stepDotCurrent,
                      s.state === "locked" && styles.stepDotLocked,
                    ]}
                  >
                    <Ionicons
                      name={s.icon}
                      size={16}
                      color={
                        s.state === "done"
                          ? styles._iconOnSuccess.color
                          : s.state === "current"
                          ? styles._iconOnPrimary.color
                          : styles._iconMuted.color
                      }
                    />
                  </View>

                  {!isLast ? (
                    <View
                      style={[
                        styles.stepLine,
                        s.state === "done" && styles.stepLineDone,
                        s.state === "current" && styles.stepLineCurrent,
                        s.state === "locked" && styles.stepLineLocked,
                      ]}
                    />
                  ) : null}
                </View>

                <View
                  style={[
                    styles.stepCard,
                    s.state === "current" && styles.stepCardCurrent,
                    s.state === "locked" && styles.stepCardLocked,
                  ]}
                >
                  <Text style={[styles.stepTitle, s.state === "locked" && styles.stepTitleLocked]}>{s.title}</Text>
                  <Text style={[styles.stepSub, s.state === "locked" && styles.stepSubLocked]}>{s.subtitle}</Text>

                  {!!s.ts && <Text style={[styles.stepTs, s.state === "locked" && styles.stepTsLocked]}>{s.ts}</Text>}

                  {s.action?.visible ? (
                    <TouchableOpacity style={styles.stepActionBtn} activeOpacity={0.9} onPress={s.action.onPress}>
                      <Text style={styles.stepActionText}>{s.action.label}</Text>
                      <Ionicons name="chevron-forward" size={16} color={styles._iconOnPrimary.color} />
                    </TouchableOpacity>
                  ) : null}

                  {s.docLocked ? (
                    <View style={docLockStyles.box}>
                      <Ionicons name="lock-closed-outline" size={18} color="#64748B" />
                      <Text style={docLockStyles.text}>Dokumentation frigives efter betaling</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.noteCard}>
          <Ionicons name="shield-checkmark-outline" size={18} color={styles._iconPrimary.color} />
          <Text style={styles.noteText}>
            {viewAs === "provider"
              ? "Status opdateres af dig (start/afslut) og af bådejeren (betaling/anmeldelse)."
              : "Status opdateres løbende af mekanikeren (start/afslut) og af dig (betaling/anmeldelse)."}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const docLockStyles = StyleSheet.create({
  box: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 8,
    padding: 16,
    marginTop: 10,
  },
  text: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
});
