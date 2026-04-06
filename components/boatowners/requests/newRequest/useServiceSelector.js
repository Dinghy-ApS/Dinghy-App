// components/boatowners/requests/newRequest/useServiceSelector.js
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { supabase } from "../../../../supabase";
import { getAvailableServices } from "../../../../services/providersService";
import { toFunctionInvokeError } from "../../../../services/_shared/utils";
import {
  CUSTOM_CATEGORY_KEY,
  deriveCategoryRootKey,
} from "../../../../services/categories";
import {
  useDraftStore,
  usePatchNewRequestDraft,
} from "../../../../stores/useDraftStore";

function flattenLeaves(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const n of nodes) {
    if (Array.isArray(n.children) && n.children.length > 0) {
      flattenLeaves(n.children, acc);
    } else if (n?.id && n?.name) {
      acc.push({
        id: String(n.id),
        name: String(n.name),
        label: String(n.label || n.name || n.id),
        root: String(n.root || deriveCategoryRootKey(n.id) || "misc"),
        allowFreeText: n.allowFreeText === true || String(n.id) === CUSTOM_CATEGORY_KEY,
      });
    }
  }
  return acc;
}

function normalizeLeaf(leaf) {
  if (!leaf) return null;
  const id = String(leaf.id || "").trim();
  if (!id) return null;
  const name = String(leaf.name || leaf.label || id).trim();
  return {
    id,
    name,
    label: String(leaf.label || name || id).trim() || id,
    root: String(leaf.root || deriveCategoryRootKey(id) || "misc").trim() || "misc",
    allowFreeText: leaf.allowFreeText === true || id === CUSTOM_CATEGORY_KEY,
  };
}

export default function useServiceSelector(boatId) {
  const [catalog, setCatalog] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsButtonHiddenUntil, setSuggestionsButtonHiddenUntil] = useState(0);
  const isMountedRef = useRef(true);
  const serviceQuery = useDraftStore((state) => state.newRequest.serviceQuery);
  const serviceSearchFocused = useDraftStore(
    (state) => state.newRequest.serviceSearchFocused
  );
  const selectedServices = useDraftStore(
    (state) => state.newRequest.selectedServices
  );
  const selectedRootId = useDraftStore((state) => state.newRequest.selectedRootId);
  const customCategoryText = useDraftStore((state) => state.newRequest.customCategoryText);
  const patchNewRequestDraft = usePatchNewRequestDraft();

  const setServiceQuery = useCallback(
    (nextValue) => {
      patchNewRequestDraft({ serviceQuery: String(nextValue || "") });
    },
    [patchNewRequestDraft]
  );

  const setServiceSearchFocused = useCallback(
    (nextValue) => {
      patchNewRequestDraft({
        serviceSearchFocused: !!nextValue,
      });
    },
    [patchNewRequestDraft]
  );

  const setSelectedServices = useCallback(
    (nextValue) => {
      patchNewRequestDraft((draft) => ({
        selectedServices:
          typeof nextValue === "function"
            ? nextValue(draft.selectedServices)
            : nextValue,
      }));
    },
    [patchNewRequestDraft]
  );

  const setSelectedRoot = useCallback(
    (nextValue) => {
      patchNewRequestDraft({ selectedRootId: String(nextValue || "") });
    },
    [patchNewRequestDraft]
  );

  const setCustomCategory = useCallback(
    (nextValue) => {
      patchNewRequestDraft({ customCategoryText: String(nextValue || "") });
    },
    [patchNewRequestDraft]
  );

  useEffect(() => {
    let alive = true;
    getAvailableServices()
      .then((data) => {
        if (alive) setCatalog(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (alive) setCatalog([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!catalog.length) return;

    const firstRootId = String(catalog[0]?.id || "").trim();
    const selectedLeafId = String(selectedServices?.[0]?.id || "").trim();
    const derivedRootId = deriveCategoryRootKey(selectedLeafId) || firstRootId;
    const nextRootId = selectedRootId || derivedRootId;
    const hasRoot = catalog.some((item) => String(item?.id) === nextRootId);

    if (!selectedRootId || !hasRoot) {
      setSelectedRoot(hasRoot ? nextRootId : firstRootId);
    }
  }, [catalog, selectedRootId, selectedServices, setSelectedRoot]);

  useEffect(() => {
    setSuggestions([]);
    setSuggestionsLoading(false);
  }, [boatId]);

  useEffect(() => () => {
    isMountedRef.current = false;
  }, []);

  useEffect(() => {
    if (!suggestionsButtonHiddenUntil) return undefined;

    const remainingMs = suggestionsButtonHiddenUntil - Date.now();
    if (remainingMs <= 0) {
      setSuggestionsButtonHiddenUntil(0);
      return undefined;
    }

    const timeoutId = setTimeout(() => {
      setSuggestionsButtonHiddenUntil(0);
    }, remainingMs);

    return () => clearTimeout(timeoutId);
  }, [suggestionsButtonHiddenUntil]);

  const requestSuggestions = useCallback(async () => {
    if (!boatId || suggestionsLoading) return;

    try {
      setSuggestionsLoading(true);

      const { data, error } = await supabase.functions.invoke("suggest-service-tasks", {
        body: { boat_id: boatId },
      });

      if (error) {
        throw await toFunctionInvokeError(error, "Kunne ikke hente forslag.");
      }

      if (!isMountedRef.current) return;

      if (data?.ok && Array.isArray(data.suggestions)) {
        setSuggestions(data.suggestions);
      } else {
        setSuggestions([]);
      }
    } catch (e) {
      if (!isMountedRef.current) return;

      if (e?.status === 429) {
        setSuggestionsButtonHiddenUntil(Date.now() + 60_000);
        setSuggestions([]);
        return;
      }

      console.warn("[useServiceSelector] suggest-service-tasks exception:", e?.message || e);
    } finally {
      if (isMountedRef.current) setSuggestionsLoading(false);
    }
  }, [boatId, suggestionsLoading]);

  const suggestionsButtonHidden = suggestionsButtonHiddenUntil > Date.now();
  const canRequestSuggestions =
    Boolean(boatId) && !suggestionsLoading && !suggestionsButtonHidden;

  const rootOptions = useMemo(
    () =>
      (catalog || []).map((root) => ({
        id: String(root.id),
        name: String(root.name || root.label || root.id),
        label: String(root.label || root.name || root.id),
        icon: root.icon || "construct-outline",
      })),
    [catalog]
  );

  const leaves = useMemo(() => {
    const root = (catalog || []).find((item) => String(item?.id) === String(selectedRootId || ""));
    return flattenLeaves(root?.children || [])
      .sort((a, b) => a.name.localeCompare(b.name, "da"));
  }, [catalog, selectedRootId]);

  const allLeaves = useMemo(
    () => flattenLeaves(catalog).sort((a, b) => a.name.localeCompare(b.name, "da")),
    [catalog]
  );

  const filteredLeaves = useMemo(() => {
    const q = serviceQuery.trim().toLowerCase();
    if (!q) return leaves;
    return allLeaves.filter(
      (leaf) =>
        leaf.name.toLowerCase().includes(q) ||
        leaf.label.toLowerCase().includes(q) ||
        leaf.id.toLowerCase().includes(q)
    );
  }, [allLeaves, leaves, serviceQuery]);

  const selectedService = selectedServices[0] || null;
  const selectedServiceIds = useMemo(
    () => new Set(selectedService ? [String(selectedService.id)] : []),
    [selectedService]
  );

  const selectedServiceNames = useMemo(() => {
    if (selectedService?.id === CUSTOM_CATEGORY_KEY && customCategoryText.trim()) {
      return [customCategoryText.trim()];
    }

    return selectedServices.map((s) => String(s.name || "").trim()).filter(Boolean);
  }, [customCategoryText, selectedService, selectedServices]);

  const onPickRoot = useCallback(
    (rootId) => {
      const nextRoot = (catalog || []).find((item) => String(item?.id) === String(rootId || ""));
      const firstLeaf = normalizeLeaf(nextRoot?.children?.[0]);

      setSelectedRoot(rootId);
      setServiceQuery("");
      setServiceSearchFocused(false);

      if (firstLeaf) {
        setSelectedServices([{ id: firstLeaf.id, name: firstLeaf.name }]);
      } else {
        setSelectedServices([]);
      }

      setCustomCategory("");
    },
    [catalog, setCustomCategory, setSelectedRoot, setSelectedServices, setServiceQuery, setServiceSearchFocused]
  );

  const onPickService = useCallback(
    (leaf) => {
      const nextLeaf = normalizeLeaf(leaf);
      if (!nextLeaf) return;

      setSelectedRoot(nextLeaf.root);
      setSelectedServices([{ id: nextLeaf.id, name: nextLeaf.name }]);
      if (nextLeaf.id !== CUSTOM_CATEGORY_KEY) {
        setCustomCategory("");
      }
    },
    [setCustomCategory, setSelectedRoot, setSelectedServices]
  );

  const findLeafForSuggestion = useCallback(
    (suggestionTitle) => {
      const needle = String(suggestionTitle || "").toLowerCase().trim();
      if (!needle) return null;
      const exact = allLeaves.find((l) => l.name.toLowerCase() === needle);
      if (exact) return exact;
      const partial = allLeaves.find((l) => needle.includes(l.name.toLowerCase()));
      if (partial) return partial;
      const words = needle.split(/\s+/).filter((w) => w.length > 2);
      return allLeaves.find((l) => words.some((w) => l.name.toLowerCase().includes(w))) || null;
    },
    [allLeaves]
  );

  const onPickSuggestion = useCallback(
    (suggestion) => {
      const leaf = findLeafForSuggestion(suggestion.title);
      if (leaf) {
        onPickService(leaf);
      } else {
        setServiceQuery(suggestion.title);
        setServiceSearchFocused(true);
      }
    },
    [findLeafForSuggestion, onPickService, setServiceQuery, setServiceSearchFocused]
  );

  const resetServiceSelector = useCallback(() => {
    setServiceQuery("");
    setServiceSearchFocused(false);
    setSelectedServices([]);
    setSelectedRoot("");
    setCustomCategory("");
  }, [setCustomCategory, setSelectedRoot, setSelectedServices, setServiceQuery, setServiceSearchFocused]);

  return {
    catalog,
    setCatalog,
    rootOptions,
    selectedRootId,
    setSelectedRootId: setSelectedRoot,
    customCategoryText,
    setCustomCategoryText: setCustomCategory,
    serviceQuery,
    setServiceQuery,
    serviceSearchFocused,
    setServiceSearchFocused,
    selectedServices,
    selectedService,
    leaves,
    filteredLeaves,
    selectedServiceIds,
    selectedServiceNames,
    suggestions,
    suggestionsLoading,
    canRequestSuggestions,
    suggestionsButtonHidden,
    requestSuggestions,
    findLeafForSuggestion,
    resetServiceSelector,
    onPickRoot,
    onPickService,
    onPickSuggestion,
  };
}
