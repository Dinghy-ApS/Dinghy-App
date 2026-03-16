import React, { useCallback, useEffect, useMemo, useState, useContext } from "react";
import { View, Text, Pressable, ScrollView, TextInput, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { BottomTabBarHeightContext } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useRoute } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import {
  listServiceBookEntries,
  getServiceBookComponents,
  getServiceBookSourceMeta,
  notifyOwnerServiceReminders,
} from "../../../services/servicebook";
import styles, { colors } from "../../../styles/boatowners/servicebook/serviceBookStyles";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MONTH_MS = 30 * DAY_MS; // threshold-only
const YEAR_MS = 365 * DAY_MS; // threshold-only

const DKK = (minor) => {
  const v = Number(minor);
  if (!Number.isFinite(v)) return "—";
  return new Intl.NumberFormat("da-DK", {
    style: "currency",
    currency: "DKK",
    maximumFractionDigits: 0,
  }).format(v / 100);
};

const ROOTS = [
  { id: "all", label: "Alle", icon: "layers-outline" },
  { id: "engine", label: "Motor", icon: "speedometer-outline" },
  { id: "hull", label: "Skrog", icon: "boat-outline" },
  { id: "electrical", label: "El", icon: "flash-outline" },
  { id: "rigging", label: "Rig", icon: "git-branch-outline" },
  { id: "winter", label: "Vinter", icon: "snow-outline" },
  { id: "plumbing", label: "Vand & gas", icon: "water-outline" },
  { id: "nav", label: "Elektronik", icon: "navigate-outline" },
  { id: "cleaning", label: "Rengøring", icon: "sparkles-outline" },
  { id: "misc", label: "Diverse", icon: "construct-outline" },
];

function monthKey(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "UKENDT";
  return new Intl.DateTimeFormat("da-DK", { month: "long", year: "numeric" }).format(d).toUpperCase();
}

function shortDate(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("da-DK", { day: "2-digit", month: "2-digit" }).format(d);
}

function fmtDueDate(tsMs) {
  const d = new Date(tsMs);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("da-DK", { day: "2-digit", month: "long", year: "numeric" }).format(d);
}

function pluralDa(n, one, many) {
  return n === 1 ? one : many;
}

// Calendar month diff (rounded down to whole months)
function diffInCalendarMonths(fromMs, toMs) {
  const from = new Date(fromMs);
  const to = new Date(toMs);

  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());

  // If "to day-of-month" is earlier than "from day-of-month", we haven't completed the last month yet
  if (to.getDate() < from.getDate()) months -= 1;

  return months;
}

function formatRelativeFromDeltaMs(deltaMs, fromMs, toMs) {
  const future = deltaMs > 0;
  const abs = Math.abs(deltaMs);

  // < 2 days => hours
  if (abs < 2 * DAY_MS) {
    const hours = Math.max(1, Math.round(abs / HOUR_MS));
    const unit = pluralDa(hours, "time", "timer");
    return future ? `om ${hours} ${unit}` : `for ${hours} ${unit} siden`;
  }

  // < 1 month => days
  if (abs < MONTH_MS) {
    const days = Math.max(1, Math.round(abs / DAY_MS));
    const unit = pluralDa(days, "dag", "dage");
    return future ? `om ${days} ${unit}` : `for ${days} ${unit} siden`;
  }

  // months / years use calendar months for nicer output
  const monthsAbs = Math.max(1, Math.abs(diffInCalendarMonths(fromMs, toMs)));

  // < 1 year => months
  if (abs < YEAR_MS) {
    const unit = pluralDa(monthsAbs, "måned", "måneder");
    return future ? `om ${monthsAbs} ${unit}` : `for ${monthsAbs} ${unit} siden`;
  }

  // >= 1 year => years + months
  const years = Math.floor(monthsAbs / 12);
  const remMonths = monthsAbs % 12;

  const yearUnit = pluralDa(years, "år", "år");
  if (!remMonths) {
    return future ? `om ${years} ${yearUnit}` : `for ${years} ${yearUnit} siden`;
  }

  const monthUnit = pluralDa(remMonths, "måned", "måneder");
  return future
    ? `om ${years} ${yearUnit} og ${remMonths} ${monthUnit}`
    : `for ${years} ${yearUnit} og ${remMonths} ${monthUnit} siden`;
}

function getDueForEntry(entry, nowMs, currentHours) {
  const dueCandidates = [];

  // Date-based due
  if (entry?.next_due_date) {
    const t = new Date(entry.next_due_date).getTime();
    if (Number.isFinite(t)) {
      const deltaMs = t - nowMs;
      dueCandidates.push({
        type: "date",
        value: t,
        deltaMs,
        overdue: deltaMs <= 0,
        scoreMs: deltaMs,
      });
    }
  }

  // Engine-hours based due (only if we know current engine hours)
  const hasCurrentHours = Number.isFinite(Number(currentHours));
  if (hasCurrentHours) {
    const h = Number(entry?.next_due_hours);
    if (Number.isFinite(h) && h > 0) {
      const deltaHours = h - Number(currentHours);
      const deltaMs = deltaHours * HOUR_MS; // treat as hours => ms
      dueCandidates.push({
        type: "hours",
        value: h,
        deltaMs,
        overdue: deltaHours <= 0,
        scoreMs: deltaMs,
      });
    }
  }

  if (!dueCandidates.length) return null;

  // If anything is overdue, pick the "most overdue" (earliest / smallest scoreMs)
  const overduePool = dueCandidates.filter((x) => x.overdue);
  const pool = overduePool.length ? overduePool : dueCandidates;

  pool.sort((a, b) => a.scoreMs - b.scoreMs);
  return pool[0];
}

export default function OwnerServiceBookTimelineScreen({ navigation }) {
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;

  const boatId = route?.params?.boatId;
  const boatName = route?.params?.boatName || "Båd";

  const [uid, setUid] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);

  const [q, setQ] = useState("");
  const [root, setRoot] = useState("all");
  const [componentKey, setComponentKey] = useState("all");

  useEffect(() => {
    navigation?.setOptions?.({ title: boatName });
  }, [navigation, boatName]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!alive) return;
        setUid(data?.user?.id || null);
      } catch {
        if (!alive) return;
        setUid(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!boatId) {
      setRows([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const list = await listServiceBookEntries({ boatId, ownerId: uid });
      setRows(Array.isArray(list) ? list : []);

      if (uid) {
        void notifyOwnerServiceReminders({ boat_id: boatId });
      }
    } catch (e) {
      console.error(e);
      Alert.alert("Fejl", e?.message || "Kunne ikke hente servicebog.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [boatId, uid]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const nowMs = useMemo(() => Date.now(), [rows, root, q]); // stable enough for renders

  // Current engine hours for boat (max seen in entries)
  const currentEngineHours = useMemo(() => {
    const list = Array.isArray(rows) ? rows : [];
    const nums = list.map((r) => Number(r?.engine_hours)).filter((x) => Number.isFinite(x));
    if (!nums.length) return null;
    return Math.max(...nums);
  }, [rows]);

  // rows limited by root (but NOT search text) — so “NÆSTE SERVICE” follows category chips
  const rowsByRoot = useMemo(() => {
    const list = Array.isArray(rows) ? rows : [];
    return list.filter((r) => {
      const rootOk = root === "all" || String(r?.category_root || "misc") === root;
      const componentOk =
        componentKey === "all" ||
        getServiceBookComponents(r).some((component) => String(component?.key || "") === componentKey);
      return rootOk && componentOk;
    });
  }, [rows, root, componentKey]);

  const availableComponents = useMemo(() => {
    const list = Array.isArray(rows) ? rows : [];
    const map = new Map();

    for (const row of list) {
      for (const component of getServiceBookComponents(row)) {
        const key = String(component?.key || "").trim();
        const label = String(component?.label || "").trim();
        if (!key || !label || map.has(key)) continue;
        map.set(key, { key, label });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, "da"));
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = String(q || "").trim().toLowerCase();
    const list = Array.isArray(rowsByRoot) ? rowsByRoot : [];

    return list.filter((r) => {
      if (!needle) return true;

      const hay = [
        r?.title,
        r?.service_type,
        r?.service_name,
        r?.description,
        r?.work_notes,
        r?.review_comment,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const componentText = getServiceBookComponents(r)
        .map((component) => component.label)
        .join(" ")
        .toLowerCase();

      return `${hay} ${componentText}`.includes(needle);
    });
  }, [rowsByRoot, q]);

  const sections = useMemo(() => {
    const map = new Map();
    for (const r of filtered) {
      const k = monthKey(r?.entry_date || r?.created_at);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    }
    return Array.from(map.entries()).map(([k, items]) => ({ key: k, items }));
  }, [filtered]);

  // Next due across entries (overdue-aware)
  const nextDue = useMemo(() => {
    const list = Array.isArray(rowsByRoot) ? rowsByRoot : [];
    if (!list.length) return null;

    const candidates = [];
    for (const e of list) {
      const due = getDueForEntry(e, nowMs, currentEngineHours);
      if (due) candidates.push({ ...due, entry: e });
    }

    if (!candidates.length) return null;

    const overduePool = candidates.filter((c) => c.overdue);
    const pool = overduePool.length ? overduePool : candidates;

    pool.sort((a, b) => a.scoreMs - b.scoreMs);
    return pool[0];
  }, [rowsByRoot, nowMs, currentEngineHours]);

  const bottomPad = tabBarHeight + insets.bottom + 16;

  const openEntry = useCallback(
    (entry) => navigation.navigate("OwnerServiceBookEntry", { entryId: entry.id }),
    [navigation]
  );

  // ✅ IMPORTANT: conditional return AFTER all hooks
  if (loading) {
    return (
      <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
        <View style={{ padding: 24, alignItems: "center" }}>
          <ActivityIndicator />
          <Text style={{ marginTop: 10, color: colors.muted }}>Henter servicebog…</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Helpers for labels
  const dueRelativeLabel = (due) => {
    if (!due) return null;

    if (due.type === "date") {
      const from = nowMs;
      const to = due.value;
      return formatRelativeFromDeltaMs(due.deltaMs, from, to);
    }

    // hours type: treat deltaMs as hours->ms relative duration
    // for months/years formatting we create fake "to" by adding deltaMs to now
    const from = nowMs;
    const to = nowMs + due.deltaMs;
    return formatRelativeFromDeltaMs(due.deltaMs, from, to);
  };

  const dueExactHint = (due) => {
    if (!due) return null;
    if (due.type === "date") return fmtDueDate(due.value);
    return `Ved ${Number(due.value).toFixed(1)} timer`;
  };

  return (
    <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
      {/* Tools */}
      <View style={styles.topTools}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Søg i servicebog…"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {!!q && (
            <Pressable onPress={() => setQ("")}>
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          )}
        </View>

        {/* Next due card */}
        {!!nextDue && (
          <Pressable onPress={() => openEntry(nextDue.entry)} style={[styles.card, styles.nextDueCard]}>
            <View style={styles.nextDueTopRow}>
              <Text style={styles.nextDueKicker}>{nextDue.overdue ? "FORFALDEN" : "NÆSTE SERVICE"}</Text>

              {nextDue.overdue && (
                <View style={styles.overduePill}>
                  <Text style={styles.overduePillText}>KRÆVER HANDLING</Text>
                </View>
              )}
            </View>

            <Text style={styles.nextDueTitle} numberOfLines={1}>
              {nextDue.entry?.title ||
                nextDue.entry?.service_name ||
                nextDue.entry?.service_type ||
                "Service"}
            </Text>

            <Text style={styles.nextDueSub} numberOfLines={1}>
              {dueRelativeLabel(nextDue)}
            </Text>

            <Text style={styles.nextDueHint} numberOfLines={1}>
              {dueExactHint(nextDue)}
            </Text>
          </Pressable>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {ROOTS.map((c) => {
            const active = root === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => setRoot(c.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {!!availableComponents.length && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.componentFilterRow}
          >
            <Pressable
              onPress={() => setComponentKey("all")}
              style={[styles.componentFilterChip, componentKey === "all" && styles.componentFilterChipActive]}
            >
              <Text
                style={[
                  styles.componentFilterChipText,
                  componentKey === "all" && styles.componentFilterChipTextActive,
                ]}
              >
                Alle komponenter
              </Text>
            </Pressable>

            {availableComponents.map((component) => {
              const active = componentKey === component.key;
              return (
                <Pressable
                  key={component.key}
                  onPress={() => setComponentKey(component.key)}
                  style={[styles.componentFilterChip, active && styles.componentFilterChipActive]}
                >
                  <Text style={[styles.componentFilterChipText, active && styles.componentFilterChipTextActive]}>
                    {component.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* Body */}
      {!filtered.length ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Ingen entries endnu</Text>
          <Text style={styles.emptySub}>
            Når en opgave bliver afsluttet, logges den automatisk her med dokumentation, komponenter og næste service.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.entryList, { paddingBottom: bottomPad }]}>
          {sections.map((sec) => (
            <View key={sec.key}>
              <Text style={styles.sectionHeader}>{sec.key}</Text>

              {sec.items.map((e) => {
                const dt = e?.entry_date || e?.created_at;
                const sourceMeta = getServiceBookSourceMeta(e);
                const components = getServiceBookComponents(e);

                const icon =
                  ROOTS.find((x) => x.id === String(e?.category_root || "misc"))?.icon ||
                  "construct-outline";

                const lineA = e?.work_notes || e?.description || "—";
                const matsCount = Array.isArray(e?.service_entry_materials) ? e.service_entry_materials.length : 0;
                const amount = DKK(e?.amount_minor);

                const due = getDueForEntry(e, nowMs, currentEngineHours);
                const eta = dueRelativeLabel(due);

                const isNext = !!nextDue?.entry?.id && nextDue.entry.id === e.id;

                return (
                  <Pressable key={e.id} onPress={() => openEntry(e)} style={[styles.card, styles.entryRow]}>
                    <View style={styles.entryIcon}>
                      <Ionicons name={icon} size={20} color={colors.primary} />
                    </View>

                    <View style={styles.entryMid}>
                      <Text style={styles.entryTitle} numberOfLines={1}>
                        {e?.title || e?.service_name || "Service"}
                      </Text>

                      <View style={styles.entryMetaRow}>
                        <View
                          style={[
                            styles.entrySourcePill,
                            sourceMeta.tone === "verified"
                              ? styles.entrySourcePillVerified
                              : sourceMeta.tone === "registered"
                              ? styles.entrySourcePillRegistered
                              : styles.entrySourcePillOwner,
                          ]}
                        >
                          <Text
                            style={[
                              styles.entrySourcePillText,
                              sourceMeta.tone === "verified"
                                ? styles.entrySourcePillTextVerified
                                : sourceMeta.tone === "registered"
                                ? styles.entrySourcePillTextRegistered
                                : styles.entrySourcePillTextOwner,
                            ]}
                          >
                            {sourceMeta.label}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.entryLine} numberOfLines={1}>
                        {lineA}
                      </Text>

                      <Text style={styles.entryLine} numberOfLines={1}>
                        {amount}
                        {matsCount ? ` • ${matsCount} materialer` : ""}
                        {e?.engine_hours ? ` • ${Number(e.engine_hours).toFixed(1)} t` : ""}
                      </Text>

                      {!!eta && (
                        <Text style={styles.dueEta} numberOfLines={1}>
                          {eta}
                        </Text>
                      )}

                      {!!components.length && (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.entryComponentRow}>
                          {components.map((component) => (
                            <View key={component.key} style={styles.entryComponentChip}>
                              <Text style={styles.entryComponentChipText}>{component.label}</Text>
                            </View>
                          ))}
                        </ScrollView>
                      )}
                    </View>

                    <View style={styles.entryRight}>
                      <Text style={styles.entryDate}>{shortDate(dt)}</Text>

                      {(isNext || due?.overdue) && (
                        <View style={[styles.nextPill, due?.overdue && styles.nextPillOverdue]}>
                          <Text style={[styles.nextPillText, due?.overdue && styles.nextPillTextOverdue]}>
                            {due?.overdue ? "FORFALDEN" : "NÆSTE"}
                          </Text>
                        </View>
                      )}

                      {sourceMeta.tone === "verified" && (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>HARBORHUB</Text>
                        </View>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
