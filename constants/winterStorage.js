export const WINTER_STORAGE_TASK_TYPE = "winter.storage";
export const WINTER_STORAGE_TASK_KIND = "winter_storage";
export const WINTER_STORAGE_SERVICE_NAME = "Vinteropbevaring";

export const WINTER_STORAGE_STORAGE_TYPES = [
  {
    key: "indoor",
    label: "Indendørs",
    description: "Opbevaring i hal eller lukket bygning.",
    icon: "home-outline",
  },
  {
    key: "outdoor",
    label: "Udendørs",
    description: "Opbevaring på plads eller stativ udendørs.",
    icon: "partly-sunny-outline",
  },
];

export const WINTER_STORAGE_INTAKE_METHODS = [
  {
    key: "customer_delivers",
    label: "Bådejeren afleverer",
    description: "Bådejeren sørger selv for indlevering.",
    icon: "boat-outline",
  },
  {
    key: "provider_pickup",
    label: "Vi henter båden",
    description: "Vinteropbevaring håndterer afhentning.",
    icon: "car-outline",
  },
];

export const WINTER_STORAGE_RETURN_METHODS = [
  {
    key: "customer_pickup",
    label: "Bådejeren henter",
    description: "Bådejeren afhenter igen ved sæsonstart.",
    icon: "walk-outline",
  },
  {
    key: "provider_delivers_back",
    label: "Vi leverer tilbage",
    description: "Vinteropbevaring står for returlevering.",
    icon: "navigate-outline",
  },
];

export const WINTER_STORAGE_ADD_ON_OPTIONS = [
  {
    key: "cover_service",
    label: "Presenning & afdækning",
    description: "Opsætning eller håndtering af vinterafdækning.",
  },
  {
    key: "battery_maintenance",
    label: "Batterivedligehold",
    description: "Afmontering, opladning eller løbende kontrol.",
  },
  {
    key: "winterization",
    label: "Vinterklargøring",
    description: "Tømning, frostsikring og sæsonlukning.",
  },
  {
    key: "spring_prep",
    label: "Forårsklargøring",
    description: "Klargøring inden søsætning og sæsonstart.",
  },
  {
    key: "washing_cleaning",
    label: "Vask & rengøring",
    description: "Udvendig eller indvendig rengøring under opholdet.",
  },
];

export const WINTER_STORAGE_FILE_CATEGORIES = [
  { key: "intake", label: "Indlevering", icon: "log-in-outline" },
  { key: "storage", label: "Opbevaring", icon: "archive-outline" },
  { key: "service_repair", label: "Service/Reparation", icon: "construct-outline" },
  { key: "handover", label: "Udlevering", icon: "log-out-outline" },
  { key: "payment_agreement", label: "Betaling/Aftale", icon: "document-text-outline" },
];

export const WINTER_STORAGE_WORKFLOW_STATUSES = {
  CREATED: "created",
  AWAITING_SCHEDULING: "awaiting_scheduling",
  PLANNED_FOR_INTAKE: "planned_for_intake",
  RECEIVED: "received",
  IN_STORAGE: "in_storage",
  UNDER_SERVICE: "under_service",
  READY_FOR_SEASON: "ready_for_season",
  READY_FOR_HANDOVER: "ready_for_handover",
  COMPLETED: "completed",
};

export const WINTER_STORAGE_WORKFLOW_STATUS_OPTIONS = [
  { key: WINTER_STORAGE_WORKFLOW_STATUSES.CREATED, label: "Oprettet" },
  { key: WINTER_STORAGE_WORKFLOW_STATUSES.AWAITING_SCHEDULING, label: "Afventer planlægning" },
  { key: WINTER_STORAGE_WORKFLOW_STATUSES.PLANNED_FOR_INTAKE, label: "Planlagt til indlevering" },
  { key: WINTER_STORAGE_WORKFLOW_STATUSES.RECEIVED, label: "Modtaget" },
  { key: WINTER_STORAGE_WORKFLOW_STATUSES.IN_STORAGE, label: "I opbevaring" },
  { key: WINTER_STORAGE_WORKFLOW_STATUSES.UNDER_SERVICE, label: "Under service/reparation" },
  { key: WINTER_STORAGE_WORKFLOW_STATUSES.READY_FOR_SEASON, label: "Klar til sæson" },
  { key: WINTER_STORAGE_WORKFLOW_STATUSES.READY_FOR_HANDOVER, label: "Klar til afhentning/levering" },
  { key: WINTER_STORAGE_WORKFLOW_STATUSES.COMPLETED, label: "Afsluttet" },
];

export function getWinterStorageOption(options, value, fallbackKey = null) {
  const raw = String(value || "").trim().toLowerCase();
  const found = options.find((option) => option.key === raw);
  if (found) return found;
  return options.find((option) => option.key === fallbackKey) || null;
}

export function getWinterStorageStatusLabel(value) {
  return (
    WINTER_STORAGE_WORKFLOW_STATUS_OPTIONS.find((option) => option.key === String(value || "").trim().toLowerCase())
      ?.label || "Oprettet"
  );
}

export function getWinterStorageStorageTypeLabel(value) {
  return getWinterStorageOption(WINTER_STORAGE_STORAGE_TYPES, value)?.label || "Ikke valgt";
}

export function getWinterStorageIntakeMethodLabel(value) {
  return getWinterStorageOption(WINTER_STORAGE_INTAKE_METHODS, value)?.label || "Ikke valgt";
}

export function getWinterStorageReturnMethodLabel(value) {
  return getWinterStorageOption(WINTER_STORAGE_RETURN_METHODS, value)?.label || "Ikke valgt";
}

export function getWinterStorageFileCategoryLabel(value) {
  return getWinterStorageOption(WINTER_STORAGE_FILE_CATEGORIES, value)?.label || "Ukendt kategori";
}

export function getWinterStorageAddOnLabel(value) {
  return getWinterStorageOption(WINTER_STORAGE_ADD_ON_OPTIONS, value)?.label || String(value || "").trim();
}
