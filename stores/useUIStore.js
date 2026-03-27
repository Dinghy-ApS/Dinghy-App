import { create } from "zustand";

export const DEFAULT_PROVIDER_JOBS_FEED_FILTERS = {
  where: "",
  flexOnly: false,
  deadlineYmd: "",
  rootIds: [],
};

function normalizeProviderJobsFeedFilters(value) {
  const source = value && typeof value === "object" ? value : {};

  return {
    where: String(source.where || "").trim(),
    flexOnly: !!source.flexOnly,
    deadlineYmd: String(source.deadlineYmd || "").trim(),
    rootIds: Array.isArray(source.rootIds) ? source.rootIds.map(String) : [],
  };
}

function cloneDefaultProviderJobsFeedFilters() {
  return normalizeProviderJobsFeedFilters(DEFAULT_PROVIDER_JOBS_FEED_FILTERS);
}

export const useUIStore = create((set) => ({
  providerJobsFeedTab: "list",
  providerJobsFeedFilters: cloneDefaultProviderJobsFeedFilters(),
  providerJobsFeedSearchOpen: false,
  providerJobsFeedSelectedMapJobId: null,

  setProviderJobsFeedTab: (tab) => {
    set({
      providerJobsFeedTab: tab === "map" ? "map" : "list",
    });
  },

  setProviderJobsFeedFilters: (filters) => {
    set({
      providerJobsFeedFilters: normalizeProviderJobsFeedFilters(filters),
    });
  },

  clearProviderJobsFeedFilters: () => {
    set({
      providerJobsFeedFilters: cloneDefaultProviderJobsFeedFilters(),
    });
  },

  setProviderJobsFeedSearchOpen: (open) => {
    set({
      providerJobsFeedSearchOpen: !!open,
    });
  },

  setProviderJobsFeedSelectedMapJobId: (jobId) => {
    set({
      providerJobsFeedSelectedMapJobId:
        jobId == null || jobId === "" ? null : String(jobId),
    });
  },

  resetProviderJobsFeedTransientUI: () => {
    set({
      providerJobsFeedSearchOpen: false,
      providerJobsFeedSelectedMapJobId: null,
    });
  },
}));

export function useProviderJobsFeedTab() {
  return useUIStore((state) => state.providerJobsFeedTab);
}

export function useProviderJobsFeedFilters() {
  return useUIStore((state) => state.providerJobsFeedFilters);
}

export function useProviderJobsFeedSearchOpen() {
  return useUIStore((state) => state.providerJobsFeedSearchOpen);
}

export function useProviderJobsFeedSelectedMapJobId() {
  return useUIStore((state) => state.providerJobsFeedSelectedMapJobId);
}

export function useSetProviderJobsFeedTab() {
  return useUIStore((state) => state.setProviderJobsFeedTab);
}

export function useSetProviderJobsFeedFilters() {
  return useUIStore((state) => state.setProviderJobsFeedFilters);
}

export function useClearProviderJobsFeedFilters() {
  return useUIStore((state) => state.clearProviderJobsFeedFilters);
}

export function useSetProviderJobsFeedSearchOpen() {
  return useUIStore((state) => state.setProviderJobsFeedSearchOpen);
}

export function useSetProviderJobsFeedSelectedMapJobId() {
  return useUIStore((state) => state.setProviderJobsFeedSelectedMapJobId);
}

export function useResetProviderJobsFeedTransientUI() {
  return useUIStore((state) => state.resetProviderJobsFeedTransientUI);
}
