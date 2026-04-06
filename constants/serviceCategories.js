// constants/serviceCategories.js
//
// Single source of truth for all service categories across the app.
// Used by: OwnerLogRepairScreen, OwnerServiceBookTimelineScreen,
//          metadata.js keyword inference, and the app_meta catalog seed.
//
// ID convention:  "<root>.<leaf>"
// category_root   = first segment before "."   → stored on service_entries
// service_type    = full leaf ID               → stored on service_requests
//

export const SERVICE_CATALOG = [
  {
    id: "engine",
    name: "Motor",
    icon: "speedometer-outline",
    children: [
      { id: "engine.oil_filter",   name: "Olie- & filterskift" },
      { id: "engine.impeller",     name: "Impeller" },
      { id: "engine.cooling",      name: "Køling" },
      { id: "engine.battery",      name: "Batterier & ladning" },
      { id: "engine.fuel_system",  name: "Brændstof & filtre" },
      { id: "engine.anodes",       name: "Anoder (motor)" },
      { id: "engine.service",      name: "Motorservice (generel)" },
      { id: "engine.troubleshoot", name: "Fejlsøgning & reparation" },
    ],
  },
  {
    id: "hull",
    name: "Skrog",
    icon: "boat-outline",
    children: [
      { id: "hull.antifoul",  name: "Bundmaling" },
      { id: "hull.polish",    name: "Polering & voks" },
      { id: "hull.repair",    name: "Skrogreparation" },
      { id: "hull.propeller", name: "Propel & aksel" },
      { id: "hull.anodes",    name: "Anoder (skrog)" },
    ],
  },
  {
    id: "electrical",
    name: "El",
    icon: "flash-outline",
    children: [
      { id: "electrical.battery",      name: "Batterier & opladning" },
      { id: "electrical.lights",       name: "Navigation-/lanterner" },
      { id: "electrical.install",      name: "Elinstallation" },
      { id: "electrical.troubleshoot", name: "Fejlsøgning (el)" },
    ],
  },
  {
    id: "nav",
    name: "Elektronik",
    icon: "navigate-outline",
    children: [
      { id: "nav.plotter", name: "Plotter/ekkolod/autopilot" },
      { id: "nav.nmea",    name: "NMEA/Netværk" },
      { id: "nav.vhf",     name: "VHF/AIS" },
    ],
  },
  {
    id: "rigging",
    name: "Rig & sejl",
    icon: "git-branch-outline",
    children: [
      { id: "rigging.service", name: "Riggerservice" },
      { id: "rigging.sails",   name: "Sejlreparation" },
      { id: "rigging.mast",    name: "Mast & vant" },
    ],
  },
  {
    id: "plumbing",
    name: "Vand & gas",
    icon: "water-outline",
    children: [
      { id: "plumbing.fresh",  name: "Ferskvandssystem" },
      { id: "plumbing.waste",  name: "Toilet/holding tank" },
      { id: "plumbing.bilge",  name: "Lænseanlæg" },
      { id: "plumbing.gas",    name: "Gasinstallation" },
    ],
  },
  {
    id: "winter",
    name: "Sæsonklargøring",
    icon: "snow-outline",
    children: [
      { id: "winter.layup",      name: "Klargøring til vinter" },
      { id: "winter.commission", name: "Ibrugtagning forår" },
      { id: "winter.storage",    name: "Opbevaring" },
    ],
  },
  {
    id: "cleaning",
    name: "Rengøring",
    icon: "sparkles-outline",
    children: [
      { id: "cleaning.interior", name: "Indvendig rengøring" },
      { id: "cleaning.exterior", name: "Udvendig vask" },
      { id: "cleaning.polish",   name: "Polering (let)" },
    ],
  },
  {
    id: "safety",
    name: "Sikkerhed",
    icon: "shield-checkmark-outline",
    children: [
      { id: "safety.equipment", name: "Sikkerhedsudstyr" },
      { id: "safety.survey",    name: "Syn & inspektion" },
      { id: "safety.fire",      name: "Brandslukker" },
    ],
  },
  {
    id: "misc",
    name: "Diverse",
    icon: "construct-outline",
    children: [
      { id: "misc.transport", name: "Transport & søsætning" },
      { id: "misc.repair",    name: "Reparationer (andet)" },
      { id: "misc.custom",    name: "Andet — beskriv selv" }, // free-text fallback
    ],
  },
];

// ─── Derived helpers ──────────────────────────────────────────────────────────

/** Root-level categories for tab bars, service book grouping, etc. */
export const CATEGORY_ROOTS = SERVICE_CATALOG.map(({ id, name, icon }) => ({ id, name, icon }));

/** All leaf nodes flat — for catalog maps, autocomplete, etc. */
export const CATALOG_LEAVES = SERVICE_CATALOG.flatMap((root) =>
  root.children.map((child) => ({ ...child, root: root.id }))
);

/** Map: leaf ID → display name */
export const CATALOG_NAME_MAP = Object.fromEntries(
  CATALOG_LEAVES.map((l) => [l.id, l.name])
);

/** Extract root from a service_type ID — "engine.impeller" → "engine" */
export function categoryRootFromType(serviceType) {
  if (!serviceType) return "misc";
  const dot = String(serviceType).indexOf(".");
  return dot > 0 ? serviceType.slice(0, dot) : serviceType;
}

/** Get display meta for a root key — for icons and labels in service book */
export function getCategoryMeta(root) {
  const found = SERVICE_CATALOG.find((c) => c.id === root);
  return found
    ? { label: found.name, icon: found.icon }
    : { label: "Diverse", icon: "construct-outline" };
}

/** True if service_type is the free-text "other" slot */
export function isCustomCategory(serviceType) {
  return serviceType === "misc.custom";
}

// ─── Keyword inference map ────────────────────────────────────────────────────
// Maps leaf IDs to keywords for auto-inferring category from entry text.
// Used by inferServiceBookComponents in metadata.js.

export const CATEGORY_KEYWORDS = {
  "engine.oil_filter":   ["olie", "oil", "filter", "10w", "15w", "5w", "olieskift"],
  "engine.impeller":     ["impeller"],
  "engine.cooling":      ["køling", "cooling", "thermostat", "varmeveksler", "kølvand"],
  "engine.battery":      ["batteri", "battery", "lader", "oplad", "akku", "startbatteri"],
  "engine.fuel_system":  ["brændstof", "diesel", "benzin", "fuel", "tank", "separator", "brændstoffilter"],
  "engine.anodes":       ["anode motor", "zinkanode motor"],
  "engine.service":      ["motorservice", "motor service", "generaleftersyn"],
  "engine.troubleshoot": ["fejlsøgning motor", "motor reparation", "starter", "generator", "alternator", "laderegulator"],

  "hull.antifoul":  ["bundmaling", "antifouling", "bund", "fouling"],
  "hull.polish":    ["polering", "voks", "polish", "wax"],
  "hull.repair":    ["skrogreparation", "gelcoat", "glasfiber", "fiberglass", "reparation skrog"],
  "hull.propeller": ["propel", "propeller", "aksel"],
  "hull.anodes":    ["anode", "zink", "zinc"],

  "electrical.battery":      ["el batteri", "solcelle", "inverter", "oplader", "shore power"],
  "electrical.lights":       ["lanterne", "lanterner", "navigation lys", "running lights"],
  "electrical.install":      ["elinstallation", "kabel", "ledning", "wiring", "sikring"],
  "electrical.troubleshoot": ["el fejl", "kortslutning", "sikring", "strøm", "spænding"],

  "nav.plotter": ["plotter", "ekkolod", "autopilot", "chartplotter", "fishfinder"],
  "nav.nmea":    ["nmea", "netværk", "seatalk", "canbus"],
  "nav.vhf":     ["vhf", "ais", "radio", "dsc"],

  "rigging.service": ["riggerservice", "rig service", "standing rigging"],
  "rigging.sails":   ["sejl", "sejlreparation", "fald", "skøde"],
  "rigging.mast":    ["mast", "vant", "stag", "bardun"],

  "plumbing.fresh":  ["ferskvand", "vandtank", "drikkevand", "watermaker"],
  "plumbing.waste":  ["toilet", "holding tank", "headtank", "sort vand"],
  "plumbing.bilge":  ["lænse", "bilge", "pumpe", "pump"],
  "plumbing.gas":    ["gas", "propan", "gasinstallation"],

  "winter.layup":      ["vinterklargøring", "optrækning", "vintersejl"],
  "winter.commission": ["søsætning", "ibrugtagning", "forårsklar"],
  "winter.storage":    ["opbevaring", "vinter opbevaring"],

  "cleaning.interior": ["indvendig", "kabine", "rengøring indvendig"],
  "cleaning.exterior": ["udvendig vask", "skylning", "rengøring udvendig"],
  "cleaning.polish":   ["let polering", "håndpolering"],

  "safety.equipment": ["redningsvest", "sikkerhedsudstyr", "flare", "epirb"],
  "safety.survey":    ["syn", "inspektion", "survey", "besigtigelse"],
  "safety.fire":      ["brandslukker", "brandudstyr"],

  "misc.transport": ["transport", "trailer", "kranoptagning", "søsætning"],
  "misc.repair":    ["reparation", "diverse reparation"],
};

// Backward-compat: maps old metadata.js component keys → new leaf IDs
export const LEGACY_COMPONENT_KEY_MAP = {
  engine:          "engine.service",
  battery:         "engine.battery",
  bottom_paint:    "hull.antifoul",
  impeller:        "engine.impeller",
  oil:             "engine.oil_filter",
  anodes:          "hull.anodes",
  pump:            "plumbing.bilge",
  electrical:      "electrical.install",
  navigation:      "nav.plotter",
  hull:            "hull.repair",
  propeller:       "hull.propeller",
  rigging:         "rigging.service",
  toilet_plumbing: "plumbing.waste",
  fuel:            "engine.fuel_system",
  filters:         "engine.fuel_system",
  cooling:         "engine.cooling",
};
