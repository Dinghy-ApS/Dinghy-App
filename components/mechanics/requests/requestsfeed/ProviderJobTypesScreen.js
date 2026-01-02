// /components/mechanics/ProviderJobTypesScreen.js
import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  TextInput,
  LayoutAnimation,
  Platform,
  UIManager,
} from "react-native";

import { supabase } from "../../../../supabase";
import styles from "../../../../styles/mechanics/requests/chooseWorkStyles";
import {
  getAvailableServices,
  saveProviderServices,
  getProviderProfile,
} from "../../../../services/providersService";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/* ---- helpers (samme som ChooseWork) ---- */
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

  // flad liste -> wrap som én kategori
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
  const [uid, setUid] = useState(null);

  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState([]);
  const [expanded, setExpanded] = useState({});
  const [selected, setSelected] = useState({});
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");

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

        // fallback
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

  // 2) Hent katalog + preload valgte services fra provider-profil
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
    if (!uid) {
      Alert.alert("Ikke logget ind", "Log ind først.");
      return;
    }

    const chosen = Object.keys(selected).filter((k) => selected[k]);
    if (chosen.length === 0) {
      Alert.alert("Vælg mindst én ydelse", "Vælg fra listen.");
      return;
    }

    try {
      setSaving(true);
      await saveProviderServices(uid, chosen);
      navigation.goBack();
    } catch (e) {
      Alert.alert("Fejl ved gem", e?.message ?? "Noget gik galt.");
    } finally {
      setSaving(false);
    }
  }, [navigation, selected, uid]);

  const filteredCatalog = useMemo(
    () => filterCatalog(catalog, query),
    [catalog, query]
  );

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
        <Text style={[styles.tick, on ? styles.tickOn : styles.tickOff]}>
          {on ? "✓" : "＋"}
        </Text>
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
          activeOpacity={0.8}
        >
          <Text style={styles.categoryTitle}>{cat.name}</Text>
          <View style={styles.categoryRight}>
            <Text style={styles.categoryCount}>
              {chosenInCat}/{leafIds.length}
            </Text>
            <Text style={styles.chevron}>{expanded[cat.id] ? "▾" : "▸"}</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.categoryActions}>
          <TouchableOpacity
            onPress={() => onSelectCategoryAll(cat)}
            style={styles.smallBtn}
            activeOpacity={0.85}
            disabled={saving}
          >
            <Text style={styles.smallBtnText}>
              {allOn ? "Fravælg alle" : someOn ? "Fuldfør alle" : "Vælg alle"}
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
    <View style={styles.container}>
      <Text style={styles.subtitle}>Arbejde</Text>
      <Text style={styles.title}>Typer af opgaver</Text>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Søg fx 'motor', 'polering'…"
        style={styles.search}
        returnKeyType="search"
        editable={!saving}
      />

      <FlatList
        data={filteredCatalog}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderCategory}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
      />

      <Text style={styles.selectedInfo}>
        {selectedCount === 0 ? "Ingen valgt" : `${selectedCount} valgt`}
      </Text>

      <View style={styles.spacer} />

      <TouchableOpacity
        onPress={onSave}
        disabled={selectedCount === 0 || saving}
        style={[
          styles.doneButton,
          selectedCount === 0 || saving
            ? styles.doneButtonDisabled
            : styles.doneButtonEnabled,
        ]}
        activeOpacity={0.85}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.doneButtonText}>Gem</Text>
        )}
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
  );
}
