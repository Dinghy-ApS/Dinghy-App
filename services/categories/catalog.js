export const CUSTOM_CATEGORY_KEY = "misc.custom";

function trimText(value) {
  const out = String(value ?? "").trim();
  return out || null;
}

export function normalizeCategoryKey(value) {
  const out = trimText(value);
  return out || null;
}

export function deriveCategoryRootKey(value) {
  const key = normalizeCategoryKey(value);
  if (!key) return null;
  const [root] = key.split(".");
  return root || null;
}

export function isLeafCategoryKey(value) {
  const key = normalizeCategoryKey(value);
  return Boolean(key && key.includes("."));
}

export function isCustomCategoryKey(value) {
  return normalizeCategoryKey(value) === CUSTOM_CATEGORY_KEY;
}

function humanizeCategoryKey(value) {
  const key = normalizeCategoryKey(value);
  if (!key) return "Diverse";
  const leaf = key.split(".").pop() || key;
  return leaf
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function resolveCanonicalCategoryFields(input = {}) {
  const categoryKey = input.categoryKey ?? input.category_key;
  const serviceType = input.serviceType ?? input.service_type;
  const categoryRoot = input.categoryRoot ?? input.category_root;
  const normalizedServiceType = normalizeCategoryKey(serviceType);
  const canonicalKey =
    normalizeCategoryKey(categoryKey) ??
    (isLeafCategoryKey(normalizedServiceType) ? normalizedServiceType : null) ??
    null;

  return {
    categoryKey: canonicalKey,
    categoryRoot:
      deriveCategoryRootKey(canonicalKey) ??
      normalizeCategoryKey(categoryRoot) ??
      null,
    serviceType: normalizedServiceType ?? canonicalKey,
  };
}

function normalizeCategoryRow(row = {}) {
  const key = normalizeCategoryKey(row.key);
  if (!key) return null;

  const derivedParent = isLeafCategoryKey(key) ? deriveCategoryRootKey(key) : null;
  const parentKey = normalizeCategoryKey(row.parent_key) ?? derivedParent;
  const parsedLevel = Number(row.level);
  const level = Number.isInteger(parsedLevel) ? parsedLevel : parentKey ? 1 : 0;
  const sortOrder = Number(row.sort_order);

  return {
    key,
    parent_key: parentKey,
    level,
    label_da: trimText(row.label_da) || humanizeCategoryKey(key),
    label_en: trimText(row.label_en) || trimText(row.label_da) || humanizeCategoryKey(key),
    icon: trimText(row.icon),
    sort_order: Number.isFinite(sortOrder) ? sortOrder : 0,
    is_active: row.is_active !== false,
    allow_free_text: row.allow_free_text === true || key === CUSTOM_CATEGORY_KEY,
    created_at: row.created_at ?? null,
    updated_at: row.updated_at ?? null,
  };
}

function sortRows(a, b) {
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  return String(a.label_da || a.key).localeCompare(String(b.label_da || b.key), "da");
}

function createRootNode(row) {
  return {
    id: row.key,
    key: row.key,
    name: row.label_da,
    label: row.label_da,
    icon: row.icon || "construct-outline",
    level: 0,
    parentKey: null,
    allowFreeText: false,
    children: [],
  };
}

function createLeafNode(row) {
  return {
    id: row.key,
    key: row.key,
    name: row.label_da,
    label: row.label_da,
    icon: row.icon || "construct-outline",
    level: 1,
    parentKey: row.parent_key,
    allowFreeText: row.allow_free_text === true,
    root: deriveCategoryRootKey(row.key),
  };
}

function buildFallbackSnapshot() {
  const root = {
    id: "misc",
    key: "misc",
    name: "Diverse",
    label: "Diverse",
    icon: "construct-outline",
    level: 0,
    parentKey: null,
    allowFreeText: false,
    children: [
      {
        id: CUSTOM_CATEGORY_KEY,
        key: CUSTOM_CATEGORY_KEY,
        name: "Andet - beskriv selv",
        label: "Andet - beskriv selv",
        icon: "add-circle-outline",
        level: 1,
        parentKey: "misc",
        allowFreeText: true,
        root: "misc",
      },
    ],
  };

  const leaf = root.children[0];

  return {
    rows: [],
    roots: [root],
    leaves: [leaf],
    rootOptions: [{ id: root.id, label: root.label, icon: root.icon }],
    leafOptions: [{ key: leaf.key, label: leaf.label, root: leaf.root, id: leaf.id, name: leaf.name }],
    leavesByRoot: { misc: [leaf] },
    byKey: {
      misc: {
        key: "misc",
        parent_key: null,
        level: 0,
        label_da: root.label,
        label_en: "Miscellaneous",
        icon: root.icon,
        sort_order: 0,
        is_active: true,
        allow_free_text: false,
        created_at: null,
        updated_at: null,
      },
      [CUSTOM_CATEGORY_KEY]: {
        key: CUSTOM_CATEGORY_KEY,
        parent_key: "misc",
        level: 1,
        label_da: leaf.label,
        label_en: "Other - custom",
        icon: leaf.icon,
        sort_order: 1,
        is_active: true,
        allow_free_text: true,
        created_at: null,
        updated_at: null,
      },
    },
    labelMap: {
      [CUSTOM_CATEGORY_KEY]: leaf.label,
      misc: root.label,
    },
    rootLabelMap: { misc: root.label },
    rootMetaMap: {
      misc: { label: root.label, icon: root.icon },
    },
    hasFallbackOnly: true,
  };
}

export function buildServiceCategorySnapshot(rows = []) {
  const normalizedRows = (Array.isArray(rows) ? rows : [])
    .map((row) => normalizeCategoryRow(row))
    .filter(Boolean)
    .filter((row) => row.is_active !== false)
    .sort(sortRows);

  const hasHierarchicalLeaf = normalizedRows.some((row) => isLeafCategoryKey(row.key));
  if (!normalizedRows.length || !hasHierarchicalLeaf) {
    return buildFallbackSnapshot();
  }

  const byKey = Object.fromEntries(normalizedRows.map((row) => [row.key, row]));
  const rootNodesByKey = new Map();

  for (const row of normalizedRows) {
    if (row.level === 0 || !row.parent_key) {
      rootNodesByKey.set(row.key, createRootNode({ ...row, icon: row.icon || "construct-outline" }));
    }
  }

  for (const row of normalizedRows) {
    if (row.level === 0 || !row.parent_key) continue;
    const rootKey = deriveCategoryRootKey(row.key) || row.parent_key;
    if (!rootNodesByKey.has(rootKey)) {
      rootNodesByKey.set(
        rootKey,
        createRootNode({
          key: rootKey,
          label_da: humanizeCategoryKey(rootKey),
          icon: "construct-outline",
          sort_order: row.sort_order,
        })
      );
    }
    rootNodesByKey.get(rootKey)?.children.push(createLeafNode(row));
  }

  const roots = Array.from(rootNodesByKey.values())
    .map((root) => ({
      ...root,
      children: root.children.sort((a, b) => {
        const rowA = byKey[a.key];
        const rowB = byKey[b.key];
        return sortRows(rowA, rowB);
      }),
    }))
    .sort((a, b) => {
      const rowA = byKey[a.key] ?? { sort_order: 0, label_da: a.label };
      const rowB = byKey[b.key] ?? { sort_order: 0, label_da: b.label };
      return sortRows(rowA, rowB);
    });

  const leaves = roots.flatMap((root) => root.children);
  const labelMap = Object.fromEntries(leaves.map((leaf) => [leaf.key, leaf.label]));
  const rootLabelMap = Object.fromEntries(roots.map((root) => [root.key, root.label]));
  const rootMetaMap = Object.fromEntries(
    roots.map((root) => [root.key, { label: root.label, icon: root.icon || "construct-outline" }])
  );
  const leavesByRoot = Object.fromEntries(roots.map((root) => [root.key, root.children]));

  return {
    rows: normalizedRows,
    roots,
    leaves,
    rootOptions: roots.map((root) => ({
      id: root.id,
      label: root.label,
      icon: root.icon,
    })),
    leafOptions: leaves.map((leaf) => ({
      key: leaf.key,
      label: leaf.label,
      root: leaf.root,
      id: leaf.id,
      name: leaf.name,
      allowFreeText: leaf.allowFreeText,
    })),
    leavesByRoot,
    byKey,
    labelMap: {
      ...rootLabelMap,
      ...labelMap,
    },
    rootLabelMap,
    rootMetaMap,
    hasFallbackOnly: false,
  };
}

export function getCategoryLabel(snapshot, key, { locale = "da" } = {}) {
  const normalizedKey = normalizeCategoryKey(key);
  if (!normalizedKey) return null;
  const row = snapshot?.byKey?.[normalizedKey];
  if (row) {
    if (locale === "en") return row.label_en;
    return row.label_da;
  }

  return snapshot?.labelMap?.[normalizedKey] || humanizeCategoryKey(normalizedKey);
}

export function getCategoryMeta(snapshot, key, { locale = "da", rootOnly = false } = {}) {
  const normalizedKey = normalizeCategoryKey(key);
  const rootKey = rootOnly ? normalizedKey : deriveCategoryRootKey(normalizedKey) || normalizedKey;
  if (!rootKey) {
    return {
      key: "misc",
      label: "Diverse",
      icon: "construct-outline",
    };
  }

  const rootMeta = snapshot?.rootMetaMap?.[rootKey];
  const label = rootMeta?.label || getCategoryLabel(snapshot, rootKey, { locale }) || "Diverse";
  const icon = rootMeta?.icon || "construct-outline";

  return {
    key: rootKey,
    label,
    icon,
  };
}
