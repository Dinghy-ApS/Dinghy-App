// components/mechanics/requests/requestsfeed/ProviderJobTypesScreen.js
import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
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
  KeyboardAvoidingView,
  Keyboard,
} from "react-native";
import DinghyAlert from "../../../../services/DinghyAlert";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";

import { supabase } from "../../../../supabase";
import styles from "../../../../styles/mechanics/requests/requestsfeed/providerJobTypesStyles";
import {
  getAvailableServices,
  saveProviderServices,
  getProviderProfile,
} from "../../../../services/providersService";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/* ---- helpers ---- */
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

export default function ProviderJobTypesScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  const [uid, setUid] = useState(null);
  const [loading, setLoading] = useState(true);

  const [catalog, setCatalog] = useState([]);
  const [expanded, setExpanded] = useState({});
  const [selected, setSelected] = useState({});
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");

  // ✅ dynamisk padding så intet ligger bag bottom bar
  const [bottomBarH, setBottomBarH] = useState(0);
  const bottomOffset = tabBarHeight || 0;
  const bottomInnerPad = bottomOffset > 0 ? 12 : (insets.bottom || 0) + 12;

  // 1) Hent Supabase user id
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data: sData, error: sErr } = await supabase.auth.getSession();
        if (sErr) throw sErr;

        const sessionUserId = sData?.session?.user?.id ?? null;
        if (sessionUserId) {
          if (alive) setUid(sessionUserId);
          return;
        }

        const { data: uData, error: uErr } = await supabase.auth.getUser();
        if (uErr) throw uErr;
        if (alive) setUid(uData?.user?.id ?? null);
      } catch (e) {
        console.warn("ProviderJobTypesScreen: kunne ikke hente user:", e?.message || e);
        if (alive) setUid(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // 2) Hent katalog + preload valgte services
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await getAvailableServices();
        const shaped = normalizeCatalogShape(data);
        if (!cancelled) setCatalog(Array.isArray(shaped) ? shaped : []);

        if (uid) {
          const p = await getProviderProfile(uid);
          const arr = Array.isArray(p?.services) ? p.services : [];
          const obj = {};
          arr.forEach((id) => (obj[String(id)] = true));
          if (!cancelled) setSelected(obj);
        }
      } catch (err) {
        console.warn("ProviderJobTypesScreen: kunne ikke hente services:", err?.message || err);
        if (!cancelled) setCatalog([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [uid]);

  const selectedCount = useMemo(
    () => Object.values(selected).filter(Boolean).length,
    [selected]
  );

  const onToggleLeaf = useCallback((leafId) => {
    setSelected((prev) => ({ ...prev, [leafId]: !prev[leafId] }));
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
      return next;
    });
  }, []);

  const onSave = useCallback(async () => {
    Keyboard.dismiss();

    if (!uid) {
      DinghyAlert.show("Ikke logget ind", "Log ind først.", { type: "danger" });
      return;
    }

    const chosen = Object.keys(selected).filter((k) => selected[k]);
    if (chosen.length === 0) {
      DinghyAlert.show("Vælg mindst én ydelse", "Vælg fra listen.", { type: "info" });
      return;
    }

    try {
      setSaving(true);
      await saveProviderServices(uid, chosen);

      // ✅ goBack er fint — JobsFeed refresher nu provider-profil på focus
      navigation.goBack();
    } catch (e) {
      DinghyAlert.show("Fejl ved gem", e?.message ?? "Noget gik galt.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [navigation, selected, uid]);

  const filteredCatalog = useMemo(() => filterCatalog(catalog, query), [catalog, query]);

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
          <Ionicons
            name={on ? "checkmark" : "add"}
            size={16}
            color={on ? "#FFFFFF" : styles._muted.color}
          />
        </View>
      </TouchableOpacity>
    );
  };

  const renderCategory = ({ item: cat }) => {
    const leafIds = collectLeafIds(cat);
    const chosenInCat = leafIds.filter((id) => selected[id]).length;
    const allOn = chosenInCat === leafIds.length && leafIds.length > 0;
    const someOn = !allOn && chosenInCat > 0;

    return (
      <View style={styles.categoryCard}>
        <TouchableOpacity
          onPress={() => onToggleCategory(cat)}
          style={styles.categoryHeader}
          activeOpacity={0.85}
        >
          <View style={styles.categoryLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="construct-outline" size={18} color={styles._primary.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.categoryTitle}>{cat.name}</Text>
              <Text style={styles.categorySub} numberOfLines={1}>
                {chosenInCat === 0 ? "Ingen valgt" : `${chosenInCat} valgt`}
              </Text>
            </View>
          </View>

          <View style={styles.categoryRight}>
            <Text style={styles.categoryCount}>
              {chosenInCat}/{leafIds.length}
            </Text>
            <Ionicons
              name={expanded[cat.id] ? "chevron-down" : "chevron-forward"}
              size={18}
              color={styles._muted.color}
            />
          </View>
        </TouchableOpacity>

        {expanded[cat.id] && (
          <>
            <View style={styles.expandedDivider} />
            <View style={styles.categoryActions}>
              <TouchableOpacity
                onPress={() => onSelectCategoryAll(cat)}
                style={[styles.smallBtn, (allOn || someOn) && styles.smallBtnOn]}
                activeOpacity={0.85}
                disabled={saving}
              >
                <Ionicons
                  name={allOn ? "close-circle-outline" : "checkmark-done-outline"}
                  size={16}
                  color={(allOn || someOn) ? styles._primary.color : styles._muted.color}
                />
                <Text style={[styles.smallBtnText, (allOn || someOn) && styles.smallBtnTextOn]}>
                  {allOn ? "Fravælg alle" : someOn ? "Fuldfør alle" : "Vælg alle"}
                </Text>
              </TouchableOpacity>
            </View>
            {(cat.children || []).map((node) =>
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
                      <Ionicons name="checkmark-done-outline" size={16} color={styles._primary.color} />
                      <Text style={styles.subSmallBtnText}>Vælg alle</Text>
                    </TouchableOpacity>
                  </View>
                  {node.children.map((leaf) => renderLeaf(leaf))}
                </View>
              ) : (
                renderLeaf(node)
              )
            )}
          </>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator />
        <Text style={styles.loadingText}>Henter ydelser…</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={styles.header}>
        <Text style={styles.subtitle}>Arbejde</Text>
        <Text style={styles.title}>Typer af opgaver</Text>

        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={18} color={styles._muted.color} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Søg fx 'motor', 'polering'…"
            placeholderTextColor="#9CA3AF"
            style={styles.searchInput}
            returnKeyType="search"
            editable={!saving}
          />
          {!!query?.trim() && (
            <TouchableOpacity
              onPress={() => setQuery("")}
              style={styles.clearBtn}
              activeOpacity={0.85}
            >
              <Ionicons name="close" size={16} color={styles._muted.color} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <FlatList
        data={filteredCatalog}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderCategory}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: bottomBarH + bottomOffset + 18 },
        ]}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={Keyboard.dismiss}
      />

      <View
        onLayout={(e) => setBottomBarH(e.nativeEvent.layout.height)}
        style={[
          styles.bottomBar,
          {
            bottom: bottomOffset,
            paddingBottom: bottomInnerPad,
          },
        ]}
      >
        <Text style={styles.selectedInfo}>
          {selectedCount === 0 ? "Ingen valgt" : `${selectedCount} valgt`}
        </Text>

        <TouchableOpacity
          onPress={onSave}
          disabled={selectedCount === 0 || saving}
          style={[
            styles.doneButton,
            selectedCount === 0 || saving ? styles.doneButtonDisabled : styles.doneButtonEnabled,
          ]}
          activeOpacity={0.85}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.doneButtonText}>Gem</Text>}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.cancelButton}
          disabled={saving}
          activeOpacity={0.85}
        >
          <Text style={styles.cancelButtonText}>Annuller</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
