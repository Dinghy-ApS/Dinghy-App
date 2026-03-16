// services/servicebook/metadata.js
export const SERVICEBOOK_COMPONENT_OPTIONS = [
  { key: "engine", label: "Motor" },
  { key: "battery", label: "Batteri" },
  { key: "bottom_paint", label: "Bundmaling" },
  { key: "impeller", label: "Impeller" },
  { key: "oil", label: "Olie" },
  { key: "anodes", label: "Anoder" },
  { key: "pump", label: "Pumper" },
  { key: "electrical", label: "El" },
  { key: "navigation", label: "Navigation" },
  { key: "hull", label: "Skrog" },
  { key: "propeller", label: "Propel" },
  { key: "rigging", label: "Rig" },
  { key: "toilet_plumbing", label: "Toilet & VVS" },
  { key: "fuel", label: "Brændstof" },
  { key: "filters", label: "Filtre" },
  { key: "cooling", label: "Køling" },
];

const COMPONENT_LABELS = new Map(SERVICEBOOK_COMPONENT_OPTIONS.map((item) => [item.key, item.label]));

const COMPONENT_KEYWORDS = {
  engine: ["motor", "engine", "starter", "generator", "alternator", "laderegulator"],
  battery: ["batteri", "battery", "lader", "oplad", "akku"],
  bottom_paint: ["bundmaling", "antifouling", "bund", "fouling"],
  impeller: ["impeller"],
  oil: ["olie", "oil", "10w", "15w", "5w"],
  anodes: ["anode", "zink", "zinc"],
  pump: ["pumpe", "pump", "lænse", "bilge"],
  electrical: ["el", "sikring", "wiring", "ledning", "nmea", "strøm", "spænding"],
  navigation: ["navigation", "gps", "plotter", "radar", "autopilot", "ekkolod"],
  hull: ["skrog", "gelcoat", "coat", "fiberglass", "glasfiber"],
  propeller: ["propel", "propeller"],
  rigging: ["rig", "sejl", "mast", "stag", "fall"],
  toilet_plumbing: ["toilet", "vvs", "plumbing", "slange", "vand", "gas"],
  fuel: ["brændstof", "diesel", "benzin", "fuel", "tank"],
  filters: ["filter", "separator"],
  cooling: ["køling", "cooling", "thermostat", "varmeveksler"],
};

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
        const key = item.trim();
        if (!key) return null;
        return {
          key,
          label: COMPONENT_LABELS.get(key) || key,
        };
      }

      if (typeof item === "object") {
        const key = String(item.key || item.id || "").trim();
        const label = String(item.label || item.name || COMPONENT_LABELS.get(key) || "").trim();
        if (!key && !label) return null;
        return {
          key: key || label.toLowerCase().replace(/\s+/g, "_"),
          label: label || COMPONENT_LABELS.get(key) || key,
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
    entry?.service_type,
    entry?.description,
    entry?.work_notes,
    entry?.review_comment,
    ...(Array.isArray(entry?.service_entry_materials)
      ? entry.service_entry_materials.flatMap((material) => [
          material?.brand,
          material?.product_name,
          material?.spec,
          material?.part_number,
        ])
      : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const matches = SERVICEBOOK_COMPONENT_OPTIONS.filter((option) =>
    (COMPONENT_KEYWORDS[option.key] || []).some((keyword) => text.includes(keyword))
  );

  return normalizeServiceBookComponents(matches);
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

  if (sourceType === "harborhub_verified" || sourceType === "harborhub") {
    return {
      key: "harborhub_verified",
      label: "HarborHub Verified",
      tone: "verified",
      sublabel: "Betaling og opgaveflow er bekræftet via HarborHub.",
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
    nextDueHours: Number.isFinite(nextDueHours) && nextDueHours > 0 ? nextDueHours : null,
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

