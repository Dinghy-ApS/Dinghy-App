// services/servicebook/metadata.js
import { CATEGORY_KEYWORDS, LEGACY_COMPONENT_KEY_MAP } from "../../constants/serviceCategories";
import {
  deriveCategoryRootKey,
  getCachedCategoryLabel,
  getCachedLeafOptions,
  resolveCanonicalCategoryFields,
} from "../categories";

function getComponentLabel(key) {
  return getCachedCategoryLabel(key) || String(key || "").trim() || "Ukendt";
}

function buildComponentOption(option) {
  return {
    key: option.key,
    label: option.label,
    root: option.root,
    id: option.id,
    name: option.name,
  };
}

// Fallback-compatible export. Dynamic consumers should prefer getServiceBookComponentOptions().
export const SERVICEBOOK_COMPONENT_OPTIONS = getCachedLeafOptions().map(buildComponentOption);

export function getServiceBookComponentOptions() {
  return getCachedLeafOptions().map(buildComponentOption);
}

function normalizeObject(value) {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value !== "string") return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function uniqueByKey(items, keyFn) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyFn(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function normalizeServiceBookMilestones(value) {
  return normalizeObject(value);
}

export function normalizeServiceBookComponents(value) {
  const arr = Array.isArray(value) ? value : [value];

  const out = arr
    .map((item) => {
      if (!item) return null;

      if (typeof item === "string") {
        const raw = item.trim();
        if (!raw) return null;
        const key = LEGACY_COMPONENT_KEY_MAP[raw] ?? raw;
        return { key, label: getComponentLabel(key) };
      }

      if (typeof item === "object") {
        const rawKey = String(item.key || item.id || "").trim();
        const key = LEGACY_COMPONENT_KEY_MAP[rawKey] ?? rawKey;
        const label = String(item.label || item.name || getComponentLabel(key) || "").trim();
        if (!key && !label) return null;
        return {
          key: key || label.toLowerCase().replace(/\s+/g, "_"),
          label: label || getComponentLabel(key),
        };
      }

      return null;
    })
    .filter(Boolean);

  return uniqueByKey(out, (item) => item.key);
}

export function inferServiceBookComponents(entry) {
  const text = [
    entry?.title,
    entry?.service_name,
    entry?.category_key,
    entry?.service_type,
    entry?.description,
    entry?.work_notes,
    entry?.review_comment,
    ...(Array.isArray(entry?.service_entry_materials)
      ? entry.service_entry_materials.flatMap((m) => [
          m?.brand,
          m?.product_name,
          m?.spec,
          m?.part_number,
        ])
      : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const categoryFields = resolveCanonicalCategoryFields({
    categoryKey: entry?.category_key,
    serviceType: entry?.service_type,
    categoryRoot: entry?.category_root,
  });

  if (categoryFields.categoryKey) {
    return [{ key: categoryFields.categoryKey, label: getComponentLabel(categoryFields.categoryKey) }];
  }

  const matched = Object.entries(CATEGORY_KEYWORDS)
    .filter(([, keywords]) => keywords.some((kw) => text.includes(kw)))
    .map(([leafId]) => ({
      key: leafId,
      label: getComponentLabel(leafId),
    }));

  return uniqueByKey(matched, (item) => item.key);
}

export function getServiceBookComponents(entry) {
  const milestones = normalizeServiceBookMilestones(entry?.milestones);
  const stored = normalizeServiceBookComponents(milestones?.components);
  if (stored.length) return stored;
  return inferServiceBookComponents(entry);
}

export function getServiceBookSourceMeta(entry) {
  const milestones = normalizeServiceBookMilestones(entry?.milestones);
  const sourceType = String(
    milestones?.source?.type || entry?.verified_level || ""
  )
    .trim()
    .toLowerCase();

  if (sourceType === "dinghy_verified" || sourceType === "dinghy") {
    return {
      key: "dinghy_verified",
      label: "Dinghy Verified",
      tone: "verified",
      sublabel: "Betaling og opgaveflow er bekræftet via Dinghy.",
    };
  }

  if (sourceType === "mechanic_registered" || entry?.provider_id) {
    return {
      key: "mechanic_registered",
      label: "Mekaniker registreret",
      tone: "registered",
      sublabel: "Registreret direkte fra en afsluttet opgave i appen.",
    };
  }

  return {
    key: "owner_added",
    label: "Ejer tilføjet",
    tone: "owner",
    sublabel: "Tilføjet manuelt i servicebogen af bådejeren.",
  };
}

export function getServiceBookRecommendation(entry) {
  const milestones = normalizeServiceBookMilestones(entry?.milestones);
  const recommendation = normalizeObject(milestones?.recommendation);

  const notes = String(recommendation?.notes || "").trim() || null;
  const nextDueDate =
    String(recommendation?.next_due_date || entry?.next_due_date || "").trim() || null;

  const nextDueHoursRaw = recommendation?.next_due_hours ?? entry?.next_due_hours ?? null;
  const nextDueHours = Number(nextDueHoursRaw);

  return {
    notes,
    nextDueDate,
    nextDueHours:
      Number.isFinite(nextDueHours) && nextDueHours > 0 ? nextDueHours : null,
  };
}

export function hasServiceBookReminderDue(entry, { now = new Date() } = {}) {
  const recommendation = getServiceBookRecommendation(entry);
  if (!recommendation?.nextDueDate) return false;

  const due = new Date(`${recommendation.nextDueDate}T00:00:00`);
  const today = new Date(now);
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  if (Number.isNaN(due.getTime()) || Number.isNaN(today.getTime())) return false;
  return due.getTime() <= today.getTime();
}

export const categoryRootFromType = deriveCategoryRootKey;
