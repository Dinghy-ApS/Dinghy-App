// /components/mechanics/ProviderCalendarScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from "react-native";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { Calendar, LocaleConfig } from "react-native-calendars";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import { getProviderJobs } from "../../../services/providersService";
import { getCachedCategoryLabel, resolveCanonicalCategoryFields } from "../../../services/categories";
import styles, { calendarTheme, STATUS_COLORS } from "../../../styles/mechanics/profile/providerCalendarStyles";

/* ---------- Dansk lokalisering til kalender ---------- */
LocaleConfig.locales.da = {
  monthNames: [
    "januar",
    "februar",
    "marts",
    "april",
    "maj",
    "juni",
    "juli",
    "august",
    "september",
    "oktober",
    "november",
    "december",
  ],
  monthNamesShort: [
    "jan.",
    "feb.",
    "mar.",
    "apr.",
    "maj",
    "jun.",
    "jul.",
    "aug.",
    "sep.",
    "okt.",
    "nov.",
    "dec.",
  ],
  dayNames: ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"],
  dayNamesShort: ["søn", "man", "tir", "ons", "tor", "fre", "lør"],
  today: "I dag",
};
LocaleConfig.defaultLocale = "da";

/* ---------- Dato-helpers (Supabase/JSON-robuste) ---------- */
function isValidDate(d) {
  return d instanceof Date && !Number.isNaN(d.getTime());
}

function toDateMaybe(v) {
  if (!v) return null;

  // ISO string / date string
  if (typeof v === "string") {
    const d = new Date(v);
    return isValidDate(d) ? d : null;
  }

  // Unix ms / seconds
  if (typeof v === "number") {
    const ms = v < 1e12 ? v * 1000 : v;
    const d = new Date(ms);
    return isValidDate(d) ? d : null;
  }

  // Date instance
  if (v instanceof Date) return isValidDate(v) ? v : null;

  // Object that looks like { seconds, nanoseconds } (legacy)
  if (typeof v === "object" && typeof v.seconds === "number") {
    const ms = v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
    const d = new Date(ms);
    return isValidDate(d) ? d : null;
  }

  return null;
}

function ymd(d) {
  if (!isValidDate(d)) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Vælg “event-dato” for et job: payload.deadline → updated_at → created_at
function pickEventDate(job) {
  const p = job?.payload && typeof job.payload === "object" ? job.payload : null;

  return (
    toDateMaybe(p?.deadline) ||
    toDateMaybe(job?.deadline) ||
    toDateMaybe(job?.updated_at) ||
    toDateMaybe(job?.created_at)
  );
}

// Titel til kalenderen
function jobTitle(job) {
  const p = job?.payload && typeof job.payload === "object" ? job.payload : null;
  const categoryFields = resolveCanonicalCategoryFields({
    category_key: job?.category_key ?? p?.category_key ?? p?.categoryKey,
    service_type: job?.service_type ?? p?.service_type ?? p?.serviceType,
  });
  const categoryLabel = categoryFields.categoryKey
    ? getCachedCategoryLabel(categoryFields.categoryKey)
    : null;
  return (
    job?.title ||
    p?.title ||
    job?.service_name ||
    p?.service_name ||
    categoryLabel ||
    job?.category_key ||
    p?.category_key ||
    job?.service_type ||
    p?.service_type ||
    "Serviceopgave"
  );
}

// Billede/preview (hvis I har det)
function jobImage(job) {
  const p = job?.payload && typeof job.payload === "object" ? job.payload : null;
  return (
    job?.imageUrl ||
    job?.image_url ||
    job?.image ||
    p?.imageUrl ||
    p?.image_url ||
    p?.image ||
    null
  );
}

function jobLocation(job) {
  const p = job?.payload && typeof job.payload === "object" ? job.payload : null;
  return job?.address || p?.address || job?.location || p?.location || null;
}

function normalizeStatus(s) {
  const v = String(s || "").toLowerCase().trim();
  if (!v) return "assigned";

  // Hvis I har andre status navne, så map dem her:
  if (["assigned", "accepted", "booked", "tildelt"].includes(v)) return "assigned";
  if (v === "inprogress") return "in_progress";
  if (["paid", "reviewed"].includes(v)) return "completed";
  if (v === "done") return "completed";

  return v;
}

function parseYmdLocal(value) {
  if (!value) return null;
  const [year, month, day] = String(value).split("-").map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  return isValidDate(date) ? date : null;
}

function monthKeyFromDate(date) {
  const full = ymd(date);
  return full ? full.slice(0, 7) : null;
}

function formatMonthLabel(monthKey) {
  if (!monthKey) return "";
  const date = parseYmdLocal(`${monthKey}-01`);
  if (!date) return "";
  return date.toLocaleDateString("da-DK", { month: "long", year: "numeric" });
}

function formatSelectedDateLabel(dateStr) {
  const date = parseYmdLocal(dateStr);
  if (!date) return "Uden dato";
  const label = date.toLocaleDateString("da-DK", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function statusMeta(status) {
  const normalized = normalizeStatus(status);

  if (normalized === "assigned") {
    return {
      key: "assigned",
      label: "Tildelt",
      color: STATUS_COLORS.assigned,
      bg: "#EEF6FF",
      border: "#BFDBFE",
    };
  }

  if (normalized === "in_progress") {
    return {
      key: "in_progress",
      label: "I gang",
      color: STATUS_COLORS.in_progress,
      bg: "#FFF7ED",
      border: "#FED7AA",
    };
  }

  if (normalized === "completed") {
    return {
      key: "completed",
      label: "Færdig",
      color: STATUS_COLORS.completed,
      bg: "#ECFDF5",
      border: "#A7F3D0",
    };
  }

  return {
    key: normalized,
    label: "Planlagt",
    color: STATUS_COLORS.open,
    bg: "#F8FAFC",
    border: "#E2E8F0",
  };
}

export default function ProviderCalendarScreen() {
  const navigation = useNavigation();

  const [uid, setUid] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [jobs, setJobs] = useState([]);
  const [selectedDate, setSelectedDate] = useState(ymd(new Date()));
  const [visibleMonthKey, setVisibleMonthKey] = useState(monthKeyFromDate(new Date()));

  // Hent current user id (Supabase)
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!alive) return;
        setUid(data?.session?.user?.id ?? null);
      } catch (e) {
        console.warn("ProviderCalendar: kunne ikke hente session:", e?.message);
        if (alive) setUid(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!uid) {
      setJobs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      // Vi genbruger providersService.getProviderJobs (den læser service_requests hvor provider_id = uid)
      const list = await getProviderJobs(uid, 500);
      setJobs(Array.isArray(list) ? list : []);
    } catch (e) {
      console.warn("Kunne ikke hente provider jobs:", e?.message || e);
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  // Gruppér jobs pr. dato
  const jobsByDate = useMemo(() => {
    const map = {};
    for (const job of jobs) {
      const d = pickEventDate(job);
      const k = ymd(d) || "__uden_dato";
      if (!map[k]) map[k] = [];
      map[k].push(job);
    }

    Object.keys(map).forEach((k) => {
      map[k].sort((a, b) => {
        const ta = pickEventDate(a)?.getTime?.() || 0;
        const tb = pickEventDate(b)?.getTime?.() || 0;
        return ta - tb;
      });
    });

    return map;
  }, [jobs]);

  // Markeringer i kalenderen (multi-dot pr. dag afhængig af status)
  const markedDates = useMemo(() => {
    const marked = {};

    for (const [dateStr, list] of Object.entries(jobsByDate)) {
      if (dateStr === "__uden_dato") continue;

      const statusSet = new Set(list.map((j) => normalizeStatus(j.status)));

      const dots = [];
      for (const s of statusSet) {
        const color = STATUS_COLORS[s] || "#6B7280";
        dots.push({ key: s, color });
      }

      marked[dateStr] = { dots };
    }

    if (selectedDate) {
      marked[selectedDate] = {
        ...(marked[selectedDate] || {}),
        selected: true,
        selectedColor: "#0A84FF",
      };
    }

    return marked;
  }, [jobsByDate, selectedDate]);

  const listForSelectedDay = useMemo(
    () => jobsByDate[selectedDate] || [],
    [jobsByDate, selectedDate]
  );

  const monthSummary = useMemo(() => {
    const summary = {
      assigned: 0,
      in_progress: 0,
      completed: 0,
      total: 0,
    };

    for (const [dateStr, list] of Object.entries(jobsByDate)) {
      if (dateStr === "__uden_dato") continue;
      if (!visibleMonthKey || !String(dateStr).startsWith(visibleMonthKey)) continue;

      for (const job of list) {
        const key = statusMeta(job?.status).key;
        if (key === "assigned") summary.assigned += 1;
        else if (key === "in_progress") summary.in_progress += 1;
        else if (key === "completed") summary.completed += 1;
        summary.total += 1;
      }
    }

    return summary;
  }, [jobsByDate, visibleMonthKey]);

  const selectedDateLabel = useMemo(
    () => formatSelectedDateLabel(selectedDate),
    [selectedDate]
  );

  const selectedDateCountLabel = useMemo(() => {
    const count = listForSelectedDay.length;
    if (!count) return "Fri dag";
    return `${count} ${count === 1 ? "opgave" : "opgaver"}`;
  }, [listForSelectedDay.length]);

  const visibleMonthLabel = useMemo(
    () => formatMonthLabel(visibleMonthKey),
    [visibleMonthKey]
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
        <Text style={styles.centeredText}>Henter kalender…</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.container, { paddingBottom: 24 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.heroCard}>
        <Text style={styles.heroEyebrow}>Dinghy kalender</Text>
        <Text style={styles.title}>Min kalender</Text>
        <Text style={styles.heroSubtitle}>
          Hold styr på dine bookinger, aktuelle opgaver og afsluttede jobs i ét samlet overblik.
        </Text>

        <View style={styles.summaryGrid}>
          <SummaryCard label="Tildelt" value={monthSummary.assigned} color={STATUS_COLORS.assigned} />
          <SummaryCard label="I gang" value={monthSummary.in_progress} color={STATUS_COLORS.in_progress} />
          <SummaryCard label="Færdig" value={monthSummary.completed} color={STATUS_COLORS.completed} />
        </View>
      </View>

      <View style={styles.calendarWrap}>
        <View style={styles.calendarHeader}>
          <View>
            <Text style={styles.calendarEyebrow}>Månedsoverblik</Text>
            <Text style={styles.calendarTitle}>{visibleMonthLabel}</Text>
          </View>
          <View style={styles.monthBadge}>
            <Text style={styles.monthBadgeText}>
              {monthSummary.total} {monthSummary.total === 1 ? "opgave" : "opgaver"}
            </Text>
          </View>
        </View>

        <View style={styles.legendWrap}>
          <LegendDot color={STATUS_COLORS.assigned} label="Tildelt" />
          <LegendDot color={STATUS_COLORS.in_progress} label="I gang" />
          <LegendDot color={STATUS_COLORS.completed} label="Færdig" />
        </View>

        <Calendar
          markingType="multi-dot"
          markedDates={markedDates}
          onDayPress={(day) => {
            setSelectedDate(day.dateString);
            setVisibleMonthKey(String(day.dateString || "").slice(0, 7));
          }}
          onMonthChange={(month) => {
            setVisibleMonthKey(`${month.year}-${String(month.month).padStart(2, "0")}`);
          }}
          firstDay={1}
          enableSwipeMonths
          theme={calendarTheme}
        />
      </View>

      <View style={styles.dayListWrap}>
        <View style={styles.dayListHeader}>
          <View>
            <Text style={styles.dayListEyebrow}>Valgt dag</Text>
            <Text style={styles.dateHeading}>{selectedDateLabel}</Text>
          </View>
          <View style={styles.dayCountBadge}>
            <Text style={styles.dayCountBadgeText}>{selectedDateCountLabel}</Text>
          </View>
        </View>

        {listForSelectedDay.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="calendar-clear-outline" size={22} color="#0A84FF" />
            </View>
            <Text style={styles.emptyDayTitle}>Ingen opgaver denne dag</Text>
            <Text style={styles.emptyDayText}>
              Du har ingen planlagte opgaver her lige nu. Træk for at opdatere eller vælg en anden dag.
            </Text>
          </View>
        ) : (
          <View style={styles.dayItems}>
            {listForSelectedDay.map((job) => {
              const d = pickEventDate(job);
              const timeLabel = d
                ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(
                    2,
                    "0"
                  )}`
                : "—";

              const imageUri = jobImage(job);
              const status = normalizeStatus(job.status);
              const meta = statusMeta(status);
              const location = jobLocation(job);
              const description = job?.description || job?.payload?.description || "";

              return (
                <TouchableOpacity
                  key={job.id}
                  onPress={() => navigation.navigate("JobDetail", { jobId: job.id, viewAs: "provider" })}
                  style={[styles.dayItem, { borderLeftColor: meta.color }]}
                  activeOpacity={0.92}
                >
                  <View style={styles.dayItemHeader}>
                    <View style={styles.dayItemHeaderMain}>
                      <View style={styles.dayItemTitleRow}>
                        <View style={[styles.dayItemStatusDot, { backgroundColor: meta.color }]} />
                        <Text style={styles.dayItemTitle} numberOfLines={2}>
                          {jobTitle(job)}
                        </Text>
                      </View>
                      {!!description && (
                        <Text style={styles.dayItemDesc} numberOfLines={2}>
                          {description}
                        </Text>
                      )}
                    </View>

                    {imageUri ? (
                      <Image source={{ uri: imageUri }} style={styles.dayItemImage} resizeMode="cover" />
                    ) : null}
                  </View>

                  <View style={styles.dayItemMetaRow}>
                    <View style={styles.dayItemMetaChip}>
                      <Ionicons name="time-outline" size={14} color="#0A84FF" />
                      <Text style={styles.dayItemMetaText}>{timeLabel}</Text>
                    </View>
                    <StatusPill status={status} />
                  </View>

                  {location ? (
                    <View style={styles.dayItemLocationRow}>
                      <Ionicons name="location-outline" size={14} color="#64748B" />
                      <Text style={styles.dayItemLocation} numberOfLines={1}>
                        {typeof location === "string" ? location : "Se detaljer"}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.dayItemFooter}>
                    <Text style={styles.dayItemLink}>Se detaljer</Text>
                    <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function SummaryCard({ label, value, color }) {
  return (
    <View style={styles.summaryCard}>
      <View style={[styles.summaryAccent, { backgroundColor: color }]} />
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function LegendDot({ color, label }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

function StatusPill({ status }) {
  const meta = statusMeta(status);
  return (
    <View style={[styles.statusPill, { backgroundColor: meta.bg, borderColor: meta.border }]}>
      <Text style={[styles.statusPillText, { color: meta.color }]}>{meta.label}</Text>
    </View>
  );
}
