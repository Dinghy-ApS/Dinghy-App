// components/mechanics/requests/ChooseWorkScreen.js
import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  TextInput,
  LayoutAnimation,
  Platform,
  UIManager,
  SafeAreaView,
} from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";

import { supabase } from "../../../supabase";
import styles from "../../../styles/mechanics/requests/chooseWorkStyles";
import { getAvailableServices, saveProviderServices } from "../../../services/providersService";

// ✅ KORREKT STI (du ligger i components/mechanics/requests)
import OnboardingHeader from "../onboarding/OnboardingHeader";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const STORAGE_KEY = "hh.servicesSelection";

// Feather-farver (undgår styles._primary/_muted crash)
const COLOR_PRIMARY = "#0A84FF";
const COLOR_MUTED = "#64748B";

/* =========================
   Helpers
========================= */
function isLeaf(node) {
  return !!node && !!node.id && !!node.name && !Array.isArray(node.children);
}

function flattenLeaves(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const n of nodes) {
    if (!n) continue;
    if (Array.isArray(n.children) && n.children.length > 0) {
      flattenLeaves(n.children, acc);
    } else if (n.id && n.name) {
      acc.push({ id: String(n.id), name: String(n.name) });
    }
  }
  return acc;
}

function collectLeafIds(node) {
  if (!node) return [];
  if (Array.isArray(node.children) && node.children.length > 0) {
    return flattenLeaves(node.children).map((x) => x.id);
  }
  return node.id ? [String(node.id)] : [];
}

function norm(s) {
  return String(s || "").trim().toLowerCase();
}

function filterCatalog(catalog, query) {
  const q = norm(query);
  if (!q) return Array.isArray(catalog) ? catalog : [];

  const walk = (node) => {
    if (!node) return null;

    const name = norm(node.name);
    const selfMatch = name.includes(q);

    if (Array.isArray(node.children)) {
      if (selfMatch) return node;
      const kids = node.children.map((c) => walk(c)).filter(Boolean);
      if (kids.length === 0) return null;
      return { ...node, children: kids };
    }

    if (isLeaf(node)) return selfMatch ? node : null;
    return null;
  };

  return (Array.isArray(catalog) ? catalog : []).map((c) => walk(c)).filter(Boolean);
}

function normalizeCatalogShape(data) {
  if (!Array.isArray(data)) return [];

  const hasAnyChildren = data.some((x) => Array.isArray(x?.children));
  if (hasAnyChildren) return data;

  return [
    {
      id: "all_services",
      name: "Ydelser",
      children: data.map((x) => ({
        id: String(x.id),
        name: String(x.name || x.title || x.id),
      })),
    },
  ];
}

/** ✅ Feather ikon pr. kategori (ingen emojis) */
function iconForCategoryFeather(name) {
  const n = String(name || "").toLowerCase();
  if (n.includes("motor")) return "settings";
  if (n.includes("skrog")) return "shield";
  if (n.includes("el")) return "zap";
  if (n.includes("rig") || n.includes("sejl")) return "wind";
  if (n.includes("vinter")) return "cloud-snow";
  if (n.includes("vand") || n.includes("gas")) return "droplet";
  return "tool";
}

/* =========================
   Screen
========================= */

export default function ChooseWorkScreen({ navigation }) {
  const [uid, setUid] = useState(null);
  const queryClient = useQueryClient();

  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState([]);
  const [expanded, setExpanded] = useState({});
  const [selected, setSelected] = useState({});
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);

  // Hent uid (Supabase)
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!alive) return;
        setUid(data?.session?.user?.id ?? null);
      } catch (e) {
        console.warn("ChooseWorkScreen: kunne ikke hente supabase session:", e?.message);
        if (alive) setUid(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // Hent katalog + lokalt gemt valg
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await getAvailableServices();
        const shaped = normalizeCatalogShape(data);

        if (!cancelled) setCatalog(Array.isArray(shaped) ? shaped : []);

        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw && !cancelled) {
          const obj = JSON.parse(raw);
          if (obj && typeof obj === "object") setSelected(obj);
        }
      } catch (err) {
        console.warn("Kunne ikke hente services:", err?.message || err);
        if (!cancelled) setCatalog([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedCount = useMemo(() => Object.values(selected).filter(Boolean).length, [selected]);
  const anyExpanded = useMemo(() => Object.values(expanded).some(Boolean), [expanded]);

  const onToggleLeaf = useCallback((leafId) => {
    setSelected((prev) => {
      const next = { ...prev, [leafId]: !prev[leafId] };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const onToggleCategory = useCallback((category) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((e) => ({ ...e, [category.id]: !e[category.id] }));
  }, []);

  const onSelectCategoryAll = useCallback((category) => {
    const ids = collectLeafIds(category);
    setSelected((prev) => {
      const next = { ...prev };
      const allOn = ids.length > 0 && ids.every((id) => next[id]);
      ids.forEach((id) => (next[id] = !allOn));
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setSelected({});
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  }, []);

  const toggleExpandAll = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

    const next = {};
    const open = !anyExpanded;

    (catalog || []).forEach((cat) => {
      if (cat?.id) next[cat.id] = open;
    });

    setExpanded(next);
  }, [anyExpanded, catalog]);

  const finishToProviderRoot = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["providerProfile", uid] });
    navigation.reset({
      index: 0,
      routes: [{ name: "ProviderRoot" }],
    });
  }, [navigation, queryClient, uid]);

  const onDone = useCallback(async () => {
    if (!uid) {
      DinghyAlert.show("Ikke logget ind", "Log ind først.", { type: "danger" });
      return;
    }

    const chosen = Object.keys(selected).filter((k) => selected[k]);
    if (chosen.length === 0) {
      DinghyAlert.show("Vælg mindst én ydelse", "Vælg fra listen for at fortsætte.", { type: "info" });
      return;
    }

    try {
      setSaving(true);
      await saveProviderServices(uid, chosen);
      setShowSuccess(true);
    } catch (e) {
      DinghyAlert.show("Fejl ved gem", e?.message ?? "Noget gik galt.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [selected, uid]);

  const filteredCatalog = useMemo(() => filterCatalog(catalog, query), [catalog, query]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator />
        <Text style={styles.loadingText}>Henter ydelser…</Text>
      </View>
    );
  }

  const renderLeaf = (leaf) => {
    const on = !!selected[leaf.id];
    return (
      <TouchableOpacity
        key={leaf.id}
        onPress={() => onToggleLeaf(leaf.id)}
        style={[styles.leafRow, on ? styles.leafRowOn : styles.leafRowOff]}
        activeOpacity={0.85}
        disabled={saving}
      >
        <Text style={styles.leafText}>{leaf.name}</Text>

        <View style={[styles.checkPill, on ? styles.checkPillOn : styles.checkPillOff]}>
          <Feather name={on ? "check" : "plus"} size={16} color={on ? COLOR_PRIMARY : COLOR_MUTED} />
        </View>
      </TouchableOpacity>
    );
  };

  const renderCategory = ({ item: cat }) => {
    const leafIds = collectLeafIds(cat);
    const chosenInCat = leafIds.filter((id) => selected[id]).length;
    const allOn = leafIds.length > 0 && chosenInCat === leafIds.length;

    const iconName = iconForCategoryFeather(cat.name);

    return (
      <View style={styles.categoryCard}>
        <TouchableOpacity
          onPress={() => onToggleCategory(cat)}
          style={styles.categoryHeader}
          activeOpacity={0.85}
          disabled={saving}
        >
          <View style={styles.categoryLeft}>
            <View style={styles.iconBox}>
              <Feather name={iconName} size={18} color={COLOR_PRIMARY} />
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.categoryTitle} numberOfLines={1}>
                {cat.name}
              </Text>
              <Text style={styles.categorySub} numberOfLines={1}>
                Vælg det du kan hjælpe med
              </Text>
            </View>
          </View>

          <View style={styles.categoryRight}>
            <Text style={styles.categoryCount}>
              {chosenInCat}/{leafIds.length}
            </Text>

            <Feather
              name={expanded[cat.id] ? "chevron-down" : "chevron-right"}
              size={18}
              color={COLOR_MUTED}
            />
          </View>
        </TouchableOpacity>

        <View style={styles.categoryActions}>
          <TouchableOpacity
            onPress={() => onSelectCategoryAll(cat)}
            style={[styles.smallBtn, allOn && styles.smallBtnOn]}
            activeOpacity={0.85}
            disabled={saving}
          >
            <Text style={[styles.smallBtnText, allOn && styles.smallBtnTextOn]}>
              {allOn ? "Fravælg alle" : "Vælg alle"}
            </Text>
          </TouchableOpacity>
        </View>

        {expanded[cat.id] &&
          (cat.children || []).map((node) =>
            node.children?.length ? (
              <View key={node.id} style={styles.subCategoryBlock}>
                <View style={styles.subHeaderRow}>
                  <Text style={styles.subHeader}>{node.name}</Text>
                  <TouchableOpacity
                    onPress={() => onSelectCategoryAll(node)}
                    style={styles.subSmallBtn}
                    activeOpacity={0.85}
                    disabled={saving}
                  >
                    <Text style={styles.subSmallBtnText}>Vælg alle</Text>
                  </TouchableOpacity>
                </View>
                {node.children.map((leaf) => renderLeaf(leaf))}
              </View>
            ) : (
              renderLeaf(node)
            )
          )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <OnboardingHeader
        step={2}
        total={3}
        title="Vælg dine ydelser"
        subtitle="Vælg mindst én - du kan altid ændre det senere."
        onBack={() => navigation.navigate("StartTakingJobs")}
        onClose={() => navigation.navigate("StartTakingJobs")}
        helpText="Har du spørgsmål?"
        onHelp={() =>
          navigation.navigate("OnboardingHelp", {
            contactUrl: "https://www.dinghy.dk/kontakt.html",
            guideUrl: "https://www.dinghy.dk/faq.html",
          })
        }
      />

      <View style={styles.header}>
        <View style={styles.searchRow}>
          <Feather name="search" size={18} color={COLOR_MUTED} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Søg fx 'motor', 'polering'…"
            placeholderTextColor="rgba(15,23,42,0.45)"
            style={styles.searchInput}
            returnKeyType="search"
            editable={!saving}
          />

          {!!query && (
            <TouchableOpacity
              onPress={() => setQuery("")}
              style={styles.clearBtn}
              activeOpacity={0.85}
              disabled={saving}
            >
              <Feather name="x" size={18} color={COLOR_MUTED} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.toolbarRow}>
          <TouchableOpacity
            onPress={toggleExpandAll}
            style={[styles.toolbarPill, styles.toolbarPillPrimary]}
            disabled={saving}
            activeOpacity={0.85}
          >
            <Feather name={anyExpanded ? "minimize-2" : "maximize-2"} size={16} color={COLOR_PRIMARY} />
            <Text style={[styles.toolbarPillText, styles.toolbarPillTextPrimary]}>
              {anyExpanded ? "Fold alle" : "Udfold alle"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={clearAll}
            style={styles.toolbarPill}
            disabled={saving}
            activeOpacity={0.85}
          >
            <Feather name="trash-2" size={16} color={COLOR_MUTED} />
            <Text style={styles.toolbarPillText}>Ryd alle</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={filteredCatalog}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderCategory}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />

      <View style={styles.bottomBar}>
        <View style={styles.bottomLeft}>
          <Text style={styles.selectedInfo}>
            {selectedCount === 0 ? "Ingen valgt" : `${selectedCount} valgt`}
          </Text>
        </View>

        <TouchableOpacity
          onPress={onDone}
          disabled={selectedCount === 0 || saving}
          style={[
            styles.doneButton,
            selectedCount === 0 || saving ? styles.doneButtonDisabled : styles.doneButtonEnabled,
          ]}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Feather name="check" size={18} color="#fff" />
              <Text style={styles.doneButtonText}>Færdig</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => navigation.navigate("StartTakingJobs")}
          style={styles.cancelButton}
          disabled={saving}
          activeOpacity={0.85}
        >
          <Text style={styles.cancelButtonText}>Tilbage</Text>
        </TouchableOpacity>
      </View>

      {showSuccess && (
        <View style={styles.successOverlay}>
          <View style={styles.successCard}>
            <View style={styles.successIcon}>
              <Feather name="check-circle" size={22} color={COLOR_PRIMARY} />
            </View>

            <Text style={styles.successTitle}>Du er klar!</Text>
            <Text style={styles.successSub}>Din profil er sat op. Du kan nu begynde at tage opgaver.</Text>

            <TouchableOpacity onPress={finishToProviderRoot} style={styles.successBtn} activeOpacity={0.9}>
              <Text style={styles.successBtnText}>Se opgaver</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setShowSuccess(false)}
              style={styles.successSecondary}
              activeOpacity={0.85}
            >
              <Text style={styles.successSecondaryText}>Bliv her og redigér</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}
