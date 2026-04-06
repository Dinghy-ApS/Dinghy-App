import { supabase } from "../../supabase";
import {
  CUSTOM_CATEGORY_KEY,
  buildServiceCategorySnapshot,
  deriveCategoryRootKey,
  getCategoryLabel,
  getCategoryMeta,
  isCustomCategoryKey,
  isLeafCategoryKey,
  normalizeCategoryKey,
  resolveCanonicalCategoryFields,
} from "./catalog";

const FULL_SELECT =
  "key,parent_key,level,label_da,label_en,icon,sort_order,is_active,allow_free_text,created_at,updated_at";
const LEGACY_SELECT = "key,label_da,label_en,icon,sort_order";

let cachedSnapshot = buildServiceCategorySnapshot([]);
let cachedSnapshotPromise = null;

async function loadServiceCategoryRows(selectClause) {
  return supabase
    .from("service_categories")
    .select(selectClause)
    .order("sort_order", { ascending: true })
    .order("key", { ascending: true });
}

export async function fetchServiceCategorySnapshot({ force = false } = {}) {
  if (!force && cachedSnapshotPromise) return cachedSnapshotPromise;
  if (!force && (cachedSnapshot?.rows?.length || cachedSnapshot?.hasFallbackOnly)) return cachedSnapshot;

  cachedSnapshotPromise = (async () => {
    try {
      let rows = [];

      const full = await loadServiceCategoryRows(FULL_SELECT);
      if (full.error) {
        const legacy = await loadServiceCategoryRows(LEGACY_SELECT);
        if (legacy.error) throw legacy.error;
        rows = legacy.data ?? [];
      } else {
        rows = full.data ?? [];
      }

      cachedSnapshot = buildServiceCategorySnapshot(rows);
      return cachedSnapshot;
    } catch (error) {
      console.warn("[fetchServiceCategorySnapshot] could not load categories:", error?.message || error);
      cachedSnapshot = buildServiceCategorySnapshot([]);
      return cachedSnapshot;
    } finally {
      cachedSnapshotPromise = null;
    }
  })();

  return cachedSnapshotPromise;
}

export function getCachedServiceCategorySnapshot() {
  return cachedSnapshot;
}

export async function getServiceCategoryTree(options) {
  const snapshot = await fetchServiceCategorySnapshot(options);
  return snapshot.roots.map((root) => ({
    id: root.id,
    name: root.name,
    label: root.label,
    icon: root.icon,
    children: root.children.map((child) => ({
      id: child.id,
      name: child.name,
      label: child.label,
      icon: child.icon,
      root: child.root,
      allowFreeText: child.allowFreeText,
    })),
  }));
}

export async function getServiceCategoryLeafLabelMap(options) {
  const snapshot = await fetchServiceCategorySnapshot(options);
  const map = {};
  for (const leaf of snapshot.leaves) {
    map[leaf.key] = leaf.label;
  }
  return map;
}

export async function getServiceCategoryRootOptions(options) {
  const snapshot = await fetchServiceCategorySnapshot(options);
  return snapshot.rootOptions;
}

export async function getServiceCategoryLeavesForRoot(rootKey, options) {
  const snapshot = await fetchServiceCategorySnapshot(options);
  return snapshot.leavesByRoot?.[normalizeCategoryKey(rootKey) || ""] ?? [];
}

export async function getServiceCategoryRootMetaMap(options) {
  const snapshot = await fetchServiceCategorySnapshot(options);
  return snapshot.rootMetaMap ?? {};
}

export function getCachedCategoryLabel(key, options) {
  return getCategoryLabel(cachedSnapshot, key, options);
}

export function getCachedCategoryMeta(key, options) {
  return getCategoryMeta(cachedSnapshot, key, options);
}

export function getCachedLeafOptions() {
  return cachedSnapshot.leafOptions;
}

export function getCachedRootOptions() {
  return cachedSnapshot.rootOptions;
}

export function getCachedLeavesForRoot(rootKey) {
  return cachedSnapshot.leavesByRoot?.[normalizeCategoryKey(rootKey) || ""] ?? [];
}

export function getCachedRootMetaMap() {
  return cachedSnapshot.rootMetaMap ?? {};
}

export {
  CUSTOM_CATEGORY_KEY,
  deriveCategoryRootKey,
  isCustomCategoryKey,
  isLeafCategoryKey,
  normalizeCategoryKey,
  resolveCanonicalCategoryFields,
};
