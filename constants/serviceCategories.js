// constants/serviceCategories.js
//
// Runtime category source of truth now lives in `service_categories` and is
// accessed through `services/categories`. This file only keeps legacy keyword
// inference + legacy component-key mappings needed for backwards-compatible
// rendering and controlled backfills.

import {
  CUSTOM_CATEGORY_KEY,
  deriveCategoryRootKey,
  getCachedCategoryMeta,
  isCustomCategoryKey,
} from "../services/categories";

export const CATEGORY_KEYWORDS = {
  "engine.oil_filter": ["olie", "oil", "filter", "10w", "15w", "5w", "olieskift"],
  "engine.impeller": ["impeller"],
  "engine.cooling": ["køling", "cooling", "thermostat", "varmeveksler", "kølvand"],
  "engine.battery": ["batteri", "battery", "lader", "oplad", "akku", "startbatteri"],
  "engine.fuel_system": ["brændstof", "diesel", "benzin", "fuel", "tank", "separator", "brændstoffilter"],
  "engine.anodes": ["anode motor", "zinkanode motor"],
  "engine.service": ["motorservice", "motor service", "generaleftersyn"],
  "engine.troubleshoot": ["fejlsøgning motor", "motor reparation", "starter", "generator", "alternator", "laderegulator"],

  "hull.antifoul": ["bundmaling", "antifouling", "bund", "fouling"],
  "hull.polish": ["polering", "voks", "polish", "wax"],
  "hull.repair": ["skrogreparation", "gelcoat", "glasfiber", "fiberglass", "reparation skrog"],
  "hull.propeller": ["propel", "propeller", "aksel"],
  "hull.anodes": ["anode", "zink", "zinc"],

  "electrical.battery": ["el batteri", "solcelle", "inverter", "oplader", "shore power"],
  "electrical.lights": ["lanterne", "lanterner", "navigation lys", "running lights"],
  "electrical.install": ["elinstallation", "kabel", "ledning", "wiring", "sikring"],
  "electrical.troubleshoot": ["el fejl", "kortslutning", "sikring", "strøm", "spænding"],

  "nav.plotter": ["plotter", "ekkolod", "autopilot", "chartplotter", "fishfinder"],
  "nav.nmea": ["nmea", "netværk", "seatalk", "canbus"],
  "nav.vhf": ["vhf", "ais", "radio", "dsc"],

  "rigging.service": ["riggerservice", "rig service", "standing rigging"],
  "rigging.sails": ["sejl", "sejlreparation", "fald", "skøde"],
  "rigging.mast": ["mast", "vant", "stag", "bardun"],

  "plumbing.fresh": ["ferskvand", "vandtank", "drikkevand", "watermaker"],
  "plumbing.waste": ["toilet", "holding tank", "headtank", "sort vand"],
  "plumbing.bilge": ["lænse", "bilge", "pumpe", "pump"],
  "plumbing.gas": ["gas", "propan", "gasinstallation"],

  "winter.layup": ["vinterklargøring", "optrækning", "vintersejl"],
  "winter.commission": ["søsætning", "ibrugtagning", "forårsklar"],
  "winter.storage": ["opbevaring", "vinter opbevaring"],

  "cleaning.interior": ["indvendig", "kabine", "rengøring indvendig"],
  "cleaning.exterior": ["udvendig vask", "skylning", "rengøring udvendig"],
  "cleaning.polish": ["let polering", "håndpolering"],

  "safety.equipment": ["redningsvest", "sikkerhedsudstyr", "flare", "epirb"],
  "safety.survey": ["syn", "inspektion", "survey", "besigtigelse"],
  "safety.fire": ["brandslukker", "brandudstyr"],

  "misc.transport": ["transport", "trailer", "kranoptagning", "søsætning"],
  "misc.repair": ["reparation", "diverse reparation"],
};

export const LEGACY_COMPONENT_KEY_MAP = {
  engine: "engine.service",
  battery: "engine.battery",
  bottom_paint: "hull.antifoul",
  impeller: "engine.impeller",
  oil: "engine.oil_filter",
  anodes: "hull.anodes",
  pump: "plumbing.bilge",
  electrical: "electrical.install",
  navigation: "nav.plotter",
  hull: "hull.repair",
  propeller: "hull.propeller",
  rigging: "rigging.service",
  toilet_plumbing: "plumbing.waste",
  fuel: "engine.fuel_system",
  filters: "engine.fuel_system",
  cooling: "engine.cooling",
};

export const categoryRootFromType = deriveCategoryRootKey;

export function getCategoryMeta(key) {
  return getCachedCategoryMeta(key, { rootOnly: true });
}

export function isCustomCategory(serviceType) {
  return isCustomCategoryKey(serviceType);
}

export { CUSTOM_CATEGORY_KEY };
