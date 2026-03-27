// components/boatowners/requests/newRequest/useServiceSelector.js
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { supabase } from "../../../../supabase";
import { getAvailableServices } from "../../../../services/providersService";
import {
  useDraftStore,
  usePatchNewRequestDraft,
} from "../../../../stores/useDraftStore";

function flattenLeaves(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const n of nodes) {
    if (Array.isArray(n.children) && n.children.length > 0) {
      flattenLeaves(n.children, acc);
    } else {
      acc.push(n);
    }
  }
  return acc;
}

/**
 * Manages service catalog, search, selection and AI suggestions.
 *
 * @param {string} boatId  – triggers AI suggestion fetch when it changes
 * @returns {{
 *   catalog, setCatalog,
 *   serviceQuery, setServiceQuery,
 *   serviceSearchFocused, setServiceSearchFocused,
 *   selectedServices,
 *   leaves, filteredLeaves,
 *   selectedServiceIds, selectedServiceNames,
 *   suggestions, suggestionsLoading,
 *   findLeafForSuggestion,
 *   resetServiceSelector,
 *   onPickService, onPickSuggestion,
 * }}
 */
export default function useServiceSelector(boatId) {
  const [catalog, setCatalog] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const suggestBoatIdRef = useRef(null);
  const serviceQuery = useDraftStore((state) => state.newRequest.serviceQuery);
  const serviceSearchFocused = useDraftStore(
    (state) => state.newRequest.serviceSearchFocused
  );
  const selectedServices = useDraftStore(
    (state) => state.newRequest.selectedServices
  );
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

  // Load catalog once on mount
  useEffect(() => {
    let alive = true;
    getAvailableServices()
      .then((data) => { if (alive) setCatalog(Array.isArray(data) ? data : []); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Fetch AI suggestions when boatId changes
  useEffect(() => {
    if (!boatId || boatId === suggestBoatIdRef.current) return;
    suggestBoatIdRef.current = boatId;

    let alive = true;
    setSuggestions([]);
    setSuggestionsLoading(true);

    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("suggest-service-tasks", {
          body: { boat_id: boatId },
        });
        if (!alive) return;
        if (error) {
          console.warn("[useServiceSelector] suggest-service-tasks error:", error?.message || error);
          return;
        }
        if (data?.ok && Array.isArray(data.suggestions)) {
          setSuggestions(data.suggestions);
        }
      } catch (e) {
        console.warn("[useServiceSelector] suggest-service-tasks exception:", e?.message || e);
      } finally {
        if (alive) setSuggestionsLoading(false);
      }
    })();

    return () => { alive = false; };
  }, [boatId]);

  const leaves = useMemo(() => {
    const raw = flattenLeaves(catalog);
    return raw.sort((a, b) => a.name.localeCompare(b.name, "da"));
  }, [catalog]);

  const filteredLeaves = useMemo(() => {
    const q = serviceQuery.trim().toLowerCase();
    if (!q) return leaves;
    return leaves.filter(
      (l) => l.name.toLowerCase().includes(q) || l.id.toLowerCase().includes(q)
    );
  }, [leaves, serviceQuery]);

  const selectedServiceIds = useMemo(
    () => new Set(selectedServices.map((s) => String(s.id))),
    [selectedServices]
  );

  const selectedServiceNames = useMemo(
    () => selectedServices.map((s) => String(s.name || "").trim()).filter(Boolean),
    [selectedServices]
  );

  const onPickService = useCallback((leaf) => {
    const id = String(leaf.id);
    setSelectedServices((prev) => {
      const exists = prev.some((s) => String(s.id) === id);
      if (exists) return prev.filter((s) => String(s.id) !== id);
      return [...prev, { id, name: String(leaf.name || id) }];
    });
  }, []);

  const findLeafForSuggestion = useCallback(
    (suggestionTitle) => {
      const needle = String(suggestionTitle || "").toLowerCase().trim();
      if (!needle) return null;
      const exact = leaves.find((l) => l.name.toLowerCase() === needle);
      if (exact) return exact;
      const partial = leaves.find((l) => needle.includes(l.name.toLowerCase()));
      if (partial) return partial;
      const words = needle.split(/\s+/).filter((w) => w.length > 2);
      return leaves.find((l) => words.some((w) => l.name.toLowerCase().includes(w))) || null;
    },
    [leaves]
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
    [findLeafForSuggestion, onPickService]
  );

  const resetServiceSelector = useCallback(() => {
    setServiceQuery("");
    setServiceSearchFocused(false);
    setSelectedServices([]);
  }, []);

  return {
    catalog,
    setCatalog,
    serviceQuery,
    setServiceQuery,
    serviceSearchFocused,
    setServiceSearchFocused,
    selectedServices,
    leaves,
    filteredLeaves,
    selectedServiceIds,
    selectedServiceNames,
    suggestions,
    suggestionsLoading,
    findLeafForSuggestion,
    resetServiceSelector,
    onPickService,
    onPickSuggestion,
  };
}
