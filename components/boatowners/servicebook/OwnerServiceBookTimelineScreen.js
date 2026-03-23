import React, { useCallback, useEffect, useMemo, useState, useContext, useRef } from "react";
import { View, Text, Pressable, ScrollView, TextInput, ActivityIndicator, Animated } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { BottomTabBarHeightContext } from "@react-navigation/bottom-tabs";
import { useRoute } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import {
  listenServiceEntries,
  getServiceBookComponents,
  getServiceBookSourceMeta,
  notifyOwnerServiceReminders,
} from "../../../services/servicebook";
import styles, { colors } from "../../../styles/boatowners/servicebook/serviceBookStyles";
import DinghyAlert from "../../../services/DinghyAlert";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MONTH_MS = 30 * DAY_MS;
const YEAR_MS = 365 * DAY_MS;

const DKK = (minor) => {
  const v = Number(minor);
  if (!Number.isFinite(v)) return "—";
  return new Intl.NumberFormat("da-DK", {
    style: "currency",
    currency: "DKK",
    maximumFractionDigits: 0,
  }).format(v / 100);
};

const CATEGORY_META = {
  engine:     { label: "Motor",      icon: "speedometer-outline" },
  hull:       { label: "Skrog",      icon: "boat-outline" },
  electrical: { label: "El",         icon: "flash-outline" },
  rigging:    { label: "Rig",        icon: "git-branch-outline" },
  winter:     { label: "Vinter",     icon: "snow-outline" },
  plumbing:   { label: "Vand & gas", icon: "water-outline" },
  nav:        { label: "Elektronik", icon: "navigate-outline" },
  cleaning:   { label: "Rengøring",  icon: "sparkles-outline" },
  misc:       { label: "Diverse",    icon: "construct-outline" },
};

function getCategoryMeta(root) {
  return CATEGORY_META[root] || CATEGORY_META.misc;
}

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

function diffInCalendarMonths(fromMs, toMs) {
  const from = new Date(fromMs);
  const to = new Date(toMs);
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months -= 1;
  return months;
}

function formatRelativeFromDeltaMs(deltaMs, fromMs, toMs) {
  const future = deltaMs > 0;
  const abs = Math.abs(deltaMs);

  if (abs < 2 * DAY_MS) {
    const hours = Math.max(1, Math.round(abs / HOUR_MS));
    const unit = pluralDa(hours, "time", "timer");
    return future ? `om ${hours} ${unit}` : `for ${hours} ${unit} siden`;
  }
  if (abs < MONTH_MS) {
    const days = Math.max(1, Math.round(abs / DAY_MS));
    const unit = pluralDa(days, "dag", "dage");
    return future ? `om ${days} ${unit}` : `for ${days} ${unit} siden`;
  }
  const monthsAbs = Math.max(1, Math.abs(diffInCalendarMonths(fromMs, toMs)));
  if (abs < YEAR_MS) {
    const unit = pluralDa(monthsAbs, "måned", "måneder");
    return future ? `om ${monthsAbs} ${unit}` : `for ${monthsAbs} ${unit} siden`;
  }
  const years = Math.floor(monthsAbs / 12);
  const remMonths = monthsAbs % 12;
  const yearUnit = pluralDa(years, "år", "år");
  if (!remMonths) return future ? `om ${years} ${yearUnit}` : `for ${years} ${yearUnit} siden`;
  const monthUnit = pluralDa(remMonths, "måned", "måneder");
  return future
    ? `om ${years} ${yearUnit} og ${remMonths} ${monthUnit}`
    : `for ${years} ${yearUnit} og ${remMonths} ${monthUnit} siden`;
}

function getDueForEntry(entry, nowMs, currentHours) {
  const dueCandidates = [];

  if (entry?.next_due_date) {
    const t = new Date(entry.next_due_date).getTime();
    if (Number.isFinite(t)) {
      const deltaMs = t - nowMs;
      dueCandidates.push({ type: "date", value: t, deltaMs, overdue: deltaMs <= 0, scoreMs: deltaMs });
    }
  }

  const hasCurrentHours = Number.isFinite(Number(currentHours));
  if (hasCurrentHours) {
    const h = Number(entry?.next_due_hours);
    if (Number.isFinite(h) && h > 0) {
      const deltaHours = h - Number(currentHours);
      const deltaMs = deltaHours * HOUR_MS;
      dueCandidates.push({ type: "hours", value: h, deltaMs, overdue: deltaHours <= 0, scoreMs: deltaMs });
    }
  }

  if (!dueCandidates.length) return null;

  const overduePool = dueCandidates.filter((x) => x.overdue);
  const pool = overduePool.length ? overduePool : dueCandidates;
  pool.sort((a, b) => a.scoreMs - b.scoreMs);
  return pool[0];
}

// ── Timeline constants ──────────────────────────────────────────────────────
const LINE_COLOR = "#D1DCE8";
const LINE_X = 19;
const LINE_W = 2;
const DOT_SIZE = 14;
const GAP = 10;

/** Month header with continuous vertical line */
function MonthHeader({ label }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingRight: 16 }}>
      <View style={{ width: 40, alignItems: "center", paddingVertical: 14 }}>
        <View style={{ position: "absolute", left: LINE_X, top: 0, bottom: -GAP, width: LINE_W, backgroundColor: LINE_COLOR }} />
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: LINE_COLOR, zIndex: 1 }} />
      </View>
      <Text style={[styles.sectionHeader, { paddingTop: 0, paddingBottom: 0, paddingLeft: 8, flex: 1 }]}>
        {label}
      </Text>
    </View>
  );
}

/** Animated service entry row */
function TimelineEntry({ entry, globalIdx, isLast, nowMs, currentEngineHours, openEntry, dueRelativeLabel }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 380,
      delay: Math.min(globalIdx, 12) * 50,
      useNativeDriver: true,
    }).start();
  }, []);

  const dt = entry?.entry_date || entry?.created_at;
  const sourceMeta = getServiceBookSourceMeta(entry);
  const { icon } = getCategoryMeta(entry?.category_root);
  const matsCount = Array.isArray(entry?.service_entry_materials) ? entry.service_entry_materials.length : 0;
  const amount = DKK(entry?.amount_minor);
  const due = getDueForEntry(entry, nowMs, currentEngineHours);
  const eta = dueRelativeLabel(due);

  const dotColor =
    sourceMeta.tone === "verified" ? colors.successText
    : sourceMeta.tone === "registered" ? colors.primary
    : "#94A3B8";

  const metaLine = [
    amount !== "—" ? amount : null,
    matsCount ? `${matsCount} materialer` : null,
    entry?.engine_hours ? `${Number(entry.engine_hours).toFixed(1)} t` : null,
  ].filter(Boolean).join(" · ");

  return (
    <Animated.View
      style={{
        opacity: anim,
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
        flexDirection: "row",
        alignItems: "stretch",
        marginBottom: GAP,
        paddingRight: 16,
      }}
    >
      {/* Timeline line + dot */}
      <View style={{ width: 40, alignItems: "center" }}>
        {!isLast && (
          <View style={{ position: "absolute", left: LINE_X, top: 0, bottom: -GAP, width: LINE_W, backgroundColor: LINE_COLOR }} />
        )}
        <View
          style={{
            width: DOT_SIZE,
            height: DOT_SIZE,
            borderRadius: DOT_SIZE / 2,
            backgroundColor: dotColor,
            borderWidth: 2.5,
            borderColor: colors.bg,
            marginTop: 16,
            zIndex: 1,
          }}
        />
      </View>

      {/* Card */}
      <Pressable
        onPress={() => openEntry(entry)}
        style={({ pressed }) => [
          styles.card,
          { flex: 1, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.88 : 1 },
        ]}
      >
        <View style={styles.entryIcon}>
          <Ionicons name={icon} size={20} color={colors.primary} />
        </View>

        <View style={styles.entryMid}>
          <Text style={styles.entryTitle} numberOfLines={1}>
            {entry?.title || entry?.service_name || "Service"}
          </Text>
          {!!entry?.work_notes && (
            <Text style={styles.entryLine} numberOfLines={1}>{entry.work_notes}</Text>
          )}
          {!!metaLine && (
            <Text style={styles.entryLine} numberOfLines={1}>{metaLine}</Text>
          )}
          {!!eta && <Text style={styles.dueEta} numberOfLines={1}>{eta}</Text>}
        </View>

        <View style={styles.entryRight}>
          <Text style={styles.entryDate}>{shortDate(dt)}</Text>
          {due?.overdue && (
            <View style={styles.nextPillOverdue}>
              <Text style={styles.nextPillTextOverdue}>FORFALDEN</Text>
            </View>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

// ── Screen ─────────────────────────────────────────────────────────────────
export default function OwnerServiceBookTimelineScreen({ navigation }) {
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;

  const boatId   = route?.params?.boatId;
  const boatName = route?.params?.boatName || "Båd";

  const [uid,     setUid]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [rows,    setRows]    = useState([]);
  const [q,       setQ]       = useState("");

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
      } catch { if (!alive) return; setUid(null); }
    })();
    return () => { alive = false; };
  }, []);

  const notifiedRef = useRef(false);

  useEffect(() => {
    if (!boatId) {
      setRows([]);
      setLoading(false);
      return;
    }
    notifiedRef.current = false;
    return listenServiceEntries(
      boatId,
      uid || undefined,
      (list) => {
        setRows(Array.isArray(list) ? list : []);
        setLoading(false);
        if (!notifiedRef.current && uid) {
          notifiedRef.current = true;
          void notifyOwnerServiceReminders({ boat_id: boatId });
        }
      },
      (err) => {
        console.error("[Timeline] realtime error:", err?.message || err);
        DinghyAlert.show("Fejl", err?.message || "Kunne ikke hente servicebog.", { type: "danger" });
        setLoading(false);
      }
    );
  }, [boatId, uid]);

  const nowMs = useMemo(() => Date.now(), [rows, q]);

  const currentEngineHours = useMemo(() => {
    const list = Array.isArray(rows) ? rows : [];
    const nums = list.map((r) => Number(r?.engine_hours)).filter((x) => Number.isFinite(x));
    return nums.length ? Math.max(...nums) : null;
  }, [rows]);

  // Full-text search only — no category filter chips
  const filtered = useMemo(() => {
    const needle = String(q || "").trim().toLowerCase();
    const list = Array.isArray(rows) ? rows : [];
    if (!needle) return list;
    return list.filter((r) => {
      const hay = [r?.title, r?.service_type, r?.service_name, r?.description, r?.work_notes, r?.review_comment]
        .filter(Boolean).join(" ").toLowerCase();
      return hay.includes(needle);
    });
  }, [rows, q]);

  const sections = useMemo(() => {
    const map = new Map();
    for (const r of filtered) {
      const k = monthKey(r?.entry_date || r?.created_at);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    }
    return Array.from(map.entries()).map(([k, items]) => ({ key: k, items }));
  }, [filtered]);

  const flatItems = useMemo(() => {
    const items = [];
    let idx = 0;
    for (const sec of sections) {
      items.push({ type: "header", key: `h-${sec.key}`, label: sec.key });
      for (const e of sec.items) {
        items.push({ type: "entry", key: e.id, entry: e, idx: idx++ });
      }
    }
    return items;
  }, [sections]);

  // Per-category upcoming — uses ALL rows (unaffected by search)
  const upcomingByCategory = useMemo(() => {
    const all = Array.isArray(rows) ? rows : [];
    const map = new Map();
    for (const e of all) {
      const due = getDueForEntry(e, nowMs, currentEngineHours);
      if (!due) continue;
      const cat = String(e?.category_root || "misc");
      const existing = map.get(cat);
      if (!existing) {
        map.set(cat, { ...due, entry: e, cat });
      } else {
        const prevOverdue = existing.overdue;
        const nowOverdue = due.overdue;
        if (!prevOverdue && nowOverdue) {
          map.set(cat, { ...due, entry: e, cat });
        } else if (prevOverdue === nowOverdue && due.scoreMs < existing.scoreMs) {
          map.set(cat, { ...due, entry: e, cat });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.overdue && !b.overdue) return -1;
      if (!a.overdue && b.overdue) return 1;
      return a.scoreMs - b.scoreMs;
    });
  }, [rows, nowMs, currentEngineHours]);

  const bottomPad = tabBarHeight + insets.bottom + 16;

  const openEntry = useCallback(
    (entry) => navigation.navigate("OwnerServiceBookEntry", { entryId: entry.id }),
    [navigation]
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ marginTop: 12, color: colors.muted, fontWeight: "700" }}>Henter servicebog…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const dueRelativeLabel = (due) => {
    if (!due) return null;
    if (due.type === "date") return formatRelativeFromDeltaMs(due.deltaMs, nowMs, due.value);
    return formatRelativeFromDeltaMs(due.deltaMs, nowMs, nowMs + due.deltaMs);
  };

  const dueExactHint = (due) => {
    if (!due) return null;
    if (due.type === "date") return fmtDueDate(due.value);
    return `Ved ${Number(due.value).toFixed(1)} timer`;
  };

  return (
    <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
      {/* Top tools — search + upcoming schedule */}
      <View style={styles.topTools}>
        {/* Search */}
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
            <Pressable onPress={() => setQ("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          )}
        </View>

        {/* Upcoming service — one card per category */}
        {!!upcomingByCategory.length && (
          <View style={{ marginTop: 14 }}>
            <Text style={styles.nextDueKicker}>NÆSTE SERVICE</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, paddingTop: 8, paddingBottom: 4 }}
            >
              {upcomingByCategory.map((item) => {
                const meta    = getCategoryMeta(item.cat);
                const overdue = item.overdue;
                const rel     = dueRelativeLabel(item);
                const hint    = dueExactHint(item);

                return (
                  <Pressable
                    key={item.cat}
                    onPress={() => openEntry(item.entry)}
                    style={({ pressed }) => [
                      styles.card,
                      {
                        width: 138,
                        padding: 12,
                        gap: 5,
                        opacity: pressed ? 0.88 : 1,
                        borderColor: overdue ? "#FCA5A5" : colors.border,
                        backgroundColor: overdue ? "#FFF5F5" : colors.card,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Ionicons
                        name={meta.icon}
                        size={14}
                        color={overdue ? colors.dangerText : colors.primary}
                      />
                      <Text
                        style={{ fontSize: 11, fontWeight: "900", color: overdue ? colors.dangerText : colors.muted, letterSpacing: 0.3 }}
                        numberOfLines={1}
                      >
                        {meta.label.toUpperCase()}
                      </Text>
                    </View>
                    <Text
                      style={{ fontSize: 14, fontWeight: "900", color: overdue ? colors.dangerText : colors.text }}
                      numberOfLines={2}
                    >
                      {rel}
                    </Text>
                    {!!hint && (
                      <Text style={{ fontSize: 11, color: colors.muted, fontWeight: "700" }} numberOfLines={1}>
                        {hint}
                      </Text>
                    )}
                    {overdue && (
                      <View style={styles.overduePill}>
                        <Text style={styles.overduePillText}>FORFALDEN</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
      </View>

      {/* Body */}
      {!filtered.length ? (
        <View style={styles.emptyWrap}>
          <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.chipBorder, alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
            <Ionicons name="book-outline" size={28} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Ingen entries endnu</Text>
          <Text style={styles.emptySub}>
            {q ? "Ingen resultater matcher din søgning." : "Tryk + for at logge en reparation, eller vent til en opgave afsluttes via HarborHub."}
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingLeft: 16, paddingBottom: bottomPad + 80 }}
          showsVerticalScrollIndicator={false}
        >
          {flatItems.map((item, i) => {
            const isLastItem = i === flatItems.length - 1;
            if (item.type === "header") {
              return <MonthHeader key={item.key} label={item.label} />;
            }
            return (
              <TimelineEntry
                key={item.key}
                entry={item.entry}
                globalIdx={item.idx}
                isLast={isLastItem}
                nowMs={nowMs}
                currentEngineHours={currentEngineHours}
                openEntry={openEntry}
                dueRelativeLabel={dueRelativeLabel}
              />
            );
          })}
        </ScrollView>
      )}

      {/* FAB */}
      <Pressable
        onPress={() => navigation.navigate("OwnerLogRepair", { boatId, boatName })}
        style={({ pressed }) => ({
          position: "absolute",
          right: 20,
          bottom: bottomPad + 12,
          width: 56,
          height: 56,
          borderRadius: 999,
          backgroundColor: colors.primary,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.85 : 1,
          shadowColor: "#000",
          shadowOpacity: 0.2,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        })}
        hitSlop={8}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </Pressable>
    </SafeAreaView>
  );
}
