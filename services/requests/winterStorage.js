import {
  WINTER_STORAGE_ADD_ON_OPTIONS,
  WINTER_STORAGE_FILE_CATEGORIES,
  WINTER_STORAGE_INTAKE_METHODS,
  WINTER_STORAGE_RETURN_METHODS,
  WINTER_STORAGE_SERVICE_NAME,
  WINTER_STORAGE_STORAGE_TYPES,
  WINTER_STORAGE_TASK_KIND,
  WINTER_STORAGE_TASK_TYPE,
  WINTER_STORAGE_WORKFLOW_STATUSES,
  getWinterStorageAddOnLabel,
  getWinterStorageFileCategoryLabel,
  getWinterStorageIntakeMethodLabel,
  getWinterStorageReturnMethodLabel,
  getWinterStorageStatusLabel,
  getWinterStorageStorageTypeLabel,
} from "../../constants/winterStorage";
import { TRANSPORT_MODES } from "../../constants/transportModes";

function toFiniteOrNull(value) {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const next = Number(String(value).replace(",", "."));
  return Number.isFinite(next) ? next : null;
}

function isoOrNull(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function cleanText(value) {
  const text = String(value || "").trim();
  return text || null;
}

function normalizePricingList(items = [], defaultLabelResolver = null) {
  return (Array.isArray(items) ? items : [])
    .map((item) => {
      const key = String(item?.key || "").trim() || null;
      const label =
        cleanText(item?.label) ||
        (typeof defaultLabelResolver === "function" ? cleanText(defaultLabelResolver(key)) : null);
      const amount = toFiniteOrNull(item?.amount ?? item?.price);
      return {
        key,
        label,
        amount,
      };
    })
    .filter((item) => item.label || item.amount != null || item.key);
}

export function calculateWinterStoragePricing(rawPricing = {}) {
  const baseStoragePrice = toFiniteOrNull(rawPricing?.baseStoragePrice ?? rawPricing?.base_storage_price);
  const logisticsPrice = toFiniteOrNull(rawPricing?.logisticsPrice ?? rawPricing?.logistics_price);
  const deposit = toFiniteOrNull(rawPricing?.deposit);
  const addOns = normalizePricingList(rawPricing?.addOns ?? rawPricing?.add_ons, getWinterStorageAddOnLabel);
  const fees = normalizePricingList(rawPricing?.fees, null);

  const addOnsTotal = addOns.reduce((sum, item) => sum + (item.amount || 0), 0);
  const feesTotal = fees.reduce((sum, item) => sum + (item.amount || 0), 0);
  const totalEstimate = [baseStoragePrice, logisticsPrice, addOnsTotal, feesTotal].reduce(
    (sum, value) => sum + (value || 0),
    0
  );

  return {
    baseStoragePrice,
    logisticsPrice,
    deposit,
    addOns,
    fees,
    addOnsTotal,
    feesTotal,
    totalEstimate: totalEstimate > 0 ? totalEstimate : null,
  };
}

function normalizeWinterStorageFiles(rawFiles = []) {
  const items = Array.isArray(rawFiles) ? rawFiles : [];
  return items
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const path = cleanText(item.path ?? item.uri ?? item.url);
      if (!path) return null;
      const type = String(item.type || "image").trim().toLowerCase() === "video" ? "video" : "image";
      const category = cleanText(item.category) || "storage";
      const fileName = cleanText(item.fileName ?? item.file_name);
      return {
        ...item,
        path,
        type,
        category,
        categoryLabel: getWinterStorageFileCategoryLabel(category),
        fileName,
      };
    })
    .filter(Boolean);
}

function normalizeLocation(value) {
  if (!value || typeof value !== "object") return null;
  const lat = toFiniteOrNull(value.lat ?? value.latitude);
  const lng = toFiniteOrNull(value.lng ?? value.longitude);
  if (lat == null || lng == null) return null;
  return {
    lat,
    lng,
    label: String(value.label || "").trim(),
    geohash: value.geohash || null,
  };
}

function normalizeSelectedAddOns(rawAddOns = []) {
  return (Array.isArray(rawAddOns) ? rawAddOns : [])
    .map((item) => {
      if (!item) return null;
      if (typeof item === "string") {
        return {
          key: item,
          label: getWinterStorageAddOnLabel(item),
          enabled: true,
        };
      }

      const key = cleanText(item.key);
      if (!key) return null;

      return {
        key,
        label: cleanText(item.label) || getWinterStorageAddOnLabel(key),
        enabled: item.enabled !== false,
        price: toFiniteOrNull(item.price ?? item.amount),
      };
    })
    .filter(Boolean);
}

export function isWinterStorageRequest(value) {
  const payload = value?.payload && typeof value.payload === "object" ? value.payload : {};
  const winterPayload = payload?.winter_storage && typeof payload.winter_storage === "object"
    ? payload.winter_storage
    : null;

  const serviceType = String(
    value?.service_type ??
      value?.serviceType ??
      payload?.service_type ??
      payload?.serviceType ??
      winterPayload?.service_type ??
      ""
  )
    .trim()
    .toLowerCase();

  const taskKind = String(
    payload?.task_kind ??
      payload?.taskKind ??
      winterPayload?.task_kind ??
      winterPayload?.taskKind ??
      ""
  )
    .trim()
    .toLowerCase();

  return (
    serviceType === WINTER_STORAGE_TASK_TYPE ||
    serviceType === "winter" ||
    serviceType.startsWith("winter.") ||
    taskKind === WINTER_STORAGE_TASK_KIND ||
    !!winterPayload
  );
}

export function normalizeWinterStorageDetails(value) {
  if (!isWinterStorageRequest(value)) return null;

  const payload = value?.payload && typeof value.payload === "object" ? value.payload : {};
  const winter = payload?.winter_storage && typeof payload.winter_storage === "object"
    ? payload.winter_storage
    : {};

  const storageType =
    String(winter?.storageType ?? winter?.storage_type ?? "")
      .trim()
      .toLowerCase() || "indoor";
  const intakeMethod =
    String(winter?.logistics?.intakeMethod ?? winter?.logistics?.intake_method ?? "")
      .trim()
      .toLowerCase() || "customer_delivers";
  const returnMethod =
    String(winter?.logistics?.returnMethod ?? winter?.logistics?.return_method ?? "")
      .trim()
      .toLowerCase() || "customer_pickup";
  const workflowStatus =
    String(winter?.workflowStatus ?? winter?.workflow_status ?? "")
      .trim()
      .toLowerCase() || WINTER_STORAGE_WORKFLOW_STATUSES.CREATED;

  const pricing = calculateWinterStoragePricing(winter?.pricing);
  const selectedAddOns = normalizeSelectedAddOns(winter?.services?.addOns ?? winter?.services?.add_ons);
  const files = normalizeWinterStorageFiles(winter?.files ?? value?.media ?? payload?.media);

  const fileCategorySummary = WINTER_STORAGE_FILE_CATEGORIES.map((category) => {
    const count = files.filter((file) => file.category === category.key).length;
    return {
      ...category,
      count,
    };
  }).filter((category) => category.count > 0);

  const repairsRequested = winter?.services?.repairsRequested ?? winter?.services?.repairs_requested;

  return {
    taskKind: WINTER_STORAGE_TASK_KIND,
    workflowStatus,
    workflowStatusLabel: getWinterStorageStatusLabel(workflowStatus),
    storageType,
    storageTypeLabel: getWinterStorageStorageTypeLabel(storageType),
    logistics: {
      intakeMethod,
      intakeMethodLabel: getWinterStorageIntakeMethodLabel(intakeMethod),
      returnMethod,
      returnMethodLabel: getWinterStorageReturnMethodLabel(returnMethod),
      haulOut: Boolean(winter?.logistics?.haulOut ?? winter?.logistics?.haul_out),
      launch: Boolean(winter?.logistics?.launch ?? winter?.logistics?.launching),
    },
    services: {
      addOns: selectedAddOns,
      repairsRequested: repairsRequested === true || repairsRequested === "true",
      repairsNote: cleanText(winter?.services?.repairsNote ?? winter?.services?.repairs_note),
      serviceNote: cleanText(winter?.services?.serviceNote ?? winter?.services?.service_note),
    },
    dates: {
      startDate: isoOrNull(winter?.dates?.startDate ?? winter?.dates?.start_date),
      expectedEndDate: isoOrNull(winter?.dates?.expectedEndDate ?? winter?.dates?.expected_end_date),
      returnTiming: cleanText(winter?.dates?.returnTiming ?? winter?.dates?.return_timing),
    },
    storageLocation: normalizeLocation(winter?.storageLocation ?? winter?.storage_location ?? value?.location ?? payload?.location),
    pricing,
    files,
    fileCategorySummary,
  };
}

export function buildWinterStorageRequestData(formState = {}) {
  const location = normalizeLocation(formState?.location);
  const intakeMethod = String(formState?.intakeMethod || "customer_delivers").trim().toLowerCase();
  const returnMethod = String(formState?.returnMethod || "customer_pickup").trim().toLowerCase();
  const storageType = String(formState?.storageType || "indoor").trim().toLowerCase();
  const workflowStatus = String(formState?.workflowStatus || WINTER_STORAGE_WORKFLOW_STATUSES.CREATED)
    .trim()
    .toLowerCase();
  const addOns = normalizeSelectedAddOns(formState?.selectedAddOns);
  const fees = normalizePricingList(formState?.fees, null);
  const pricing = calculateWinterStoragePricing({
    baseStoragePrice: formState?.baseStoragePrice,
    logisticsPrice: formState?.logisticsPrice,
    deposit: formState?.deposit,
    addOns: addOns.map((item) => ({
      key: item.key,
      label: item.label,
      amount: toFiniteOrNull(item.price),
    })),
    fees,
  });
  const files = normalizeWinterStorageFiles(formState?.files);

  const title = cleanText(formState?.title) || WINTER_STORAGE_SERVICE_NAME;
  const description = cleanText(formState?.description) || "";
  const budget = pricing.totalEstimate;

  const winterStoragePayload = {
    task_kind: WINTER_STORAGE_TASK_KIND,
    workflow_status: workflowStatus,
    storage_type: storageType,
    storage_location: location,
    dates: {
      start_date: isoOrNull(formState?.startDate),
      expected_end_date: isoOrNull(formState?.expectedEndDate),
      return_timing: cleanText(formState?.returnTiming),
    },
    logistics: {
      intake_method: intakeMethod,
      return_method: returnMethod,
      haul_out: Boolean(formState?.haulOut),
      launch: Boolean(formState?.launch),
    },
    services: {
      add_ons: addOns,
      repairs_requested: Boolean(formState?.repairsRequested),
      repairs_note: cleanText(formState?.repairsNote),
      service_note: cleanText(formState?.serviceNote),
    },
    pricing: {
      base_storage_price: pricing.baseStoragePrice,
      logistics_price: pricing.logisticsPrice,
      add_ons: pricing.addOns,
      fees: pricing.fees,
      deposit: pricing.deposit,
      total_estimate: pricing.totalEstimate,
      add_ons_total: pricing.addOnsTotal || null,
      fees_total: pricing.feesTotal || null,
    },
    files,
  };

  return {
    title,
    description,
    service_type: WINTER_STORAGE_TASK_TYPE,
    service_name: WINTER_STORAGE_SERVICE_NAME,
    status: String(formState?.status || "open"),
    deadlineType: "Fleksibel",
    deadline: formState?.expectedEndDate ? isoOrNull(formState.expectedEndDate) : null,
    budget,
    location,
    transport_mode: intakeMethod === "provider_pickup" ? TRANSPORT_MODES.PICKUP : TRANSPORT_MODES.DROPOFF,
    owner_delivers_boat: intakeMethod === "customer_delivers",
    owner_delivery_distance_km: null,
    payload: {
      task_kind: WINTER_STORAGE_TASK_KIND,
      title,
      description,
      service_type: WINTER_STORAGE_TASK_TYPE,
      service_name: WINTER_STORAGE_SERVICE_NAME,
      budget,
      location,
      transport_mode: intakeMethod === "provider_pickup" ? TRANSPORT_MODES.PICKUP : TRANSPORT_MODES.DROPOFF,
      owner_delivers_boat: intakeMethod === "customer_delivers",
      winter_storage: winterStoragePayload,
      media: files,
    },
  };
}

export function getWinterStorageSummaryLines(details) {
  if (!details) return [];

  const lines = [
    details.storageTypeLabel,
    details.logistics.intakeMethodLabel,
    details.logistics.returnMethodLabel,
  ];

  if (details.logistics.haulOut) lines.push("Kræver ophejsning");
  if (details.logistics.launch) lines.push("Inkluderer søsætning");
  if (details.pricing.totalEstimate != null) lines.push(`Estimat ${details.pricing.totalEstimate} kr.`);

  return lines.filter(Boolean);
}
