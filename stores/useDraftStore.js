import { create } from "zustand";

const TRANSPORT_MECHANIC_COMES = "mechanic_comes";

function startOfDay(value = new Date()) {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

function normalizeSelectedServices(value) {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => ({
      id: String(item?.id || "").trim(),
      name: String(item?.name || "").trim(),
    }))
    .filter((item) => item.id);
}

function normalizeMediaAssets(value) {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item) => item?.uri)
    .map((item) => ({
      uri: String(item.uri),
      type: String(item.type || "image"),
      fileName: item.fileName || "",
      fileSize: Number(item.fileSize || 0),
      width: item.width,
      height: item.height,
      duration: item.duration,
    }));
}

function normalizePicked(value) {
  if (!value || typeof value !== "object") return null;

  const lat = Number(value.lat);
  const lng = Number(value.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return {
    lat,
    lng,
    label: String(value.label || "").trim(),
  };
}

function normalizeDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return startOfDay(new Date());
  return startOfDay(date);
}

function createDefaultNewRequestDraft() {
  return {
    step: 0,
    requestTitle: "",
    description: "",
    boatId: "",
    boatSelectorOpen: false,
    serviceQuery: "",
    serviceSearchFocused: false,
    selectedServices: [],
    selectedRootId: "",
    customCategoryText: "",
    mediaAssets: [],
    picked: null,
    address: "",
    addressInputFocused: false,
    transportMode: TRANSPORT_MECHANIC_COMES,
    deliveryDistanceKm: 30,
    selectedOption: "Fleksibel",
    date: startOfDay(new Date()),
    showDatePicker: false,
  };
}

function normalizeNewRequestDraft(value) {
  const source = value && typeof value === "object" ? value : {};
  const defaults = createDefaultNewRequestDraft();

  return {
    ...defaults,
    ...source,
    step: Number.isFinite(Number(source.step)) ? Number(source.step) : defaults.step,
    requestTitle: String(source.requestTitle || ""),
    description: String(source.description || ""),
    boatId: String(source.boatId || ""),
    boatSelectorOpen: !!source.boatSelectorOpen,
    serviceQuery: String(source.serviceQuery || ""),
    serviceSearchFocused: !!source.serviceSearchFocused,
    selectedServices: normalizeSelectedServices(source.selectedServices),
    selectedRootId: String(source.selectedRootId || ""),
    customCategoryText: String(source.customCategoryText || ""),
    mediaAssets: normalizeMediaAssets(source.mediaAssets),
    picked: normalizePicked(source.picked),
    address: String(source.address || ""),
    addressInputFocused: !!source.addressInputFocused,
    transportMode: String(source.transportMode || defaults.transportMode),
    deliveryDistanceKm: Number.isFinite(Number(source.deliveryDistanceKm))
      ? Number(source.deliveryDistanceKm)
      : defaults.deliveryDistanceKm,
    selectedOption: String(source.selectedOption || defaults.selectedOption),
    date: normalizeDate(source.date || defaults.date),
    showDatePicker: !!source.showDatePicker,
  };
}

export const useDraftStore = create((set) => ({
  newRequest: createDefaultNewRequestDraft(),

  patchNewRequestDraft: (patch) => {
    set((state) => {
      const current = state.newRequest;
      const nextPatch =
        typeof patch === "function" ? patch(current) : patch;

      return {
        newRequest: normalizeNewRequestDraft({
          ...current,
          ...(nextPatch || {}),
        }),
      };
    });
  },

  resetNewRequestDraft: () => {
    set({
      newRequest: createDefaultNewRequestDraft(),
    });
  },
}));

export function usePatchNewRequestDraft() {
  return useDraftStore((state) => state.patchNewRequestDraft);
}

export function useResetNewRequestDraft() {
  return useDraftStore((state) => state.resetNewRequestDraft);
}
