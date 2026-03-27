// components/boatowners/requests/newRequest/useBoatSelector.js
import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";

import { getBoats } from "../../../../services/boatsService";
import {
  useDraftStore,
  usePatchNewRequestDraft,
} from "../../../../stores/useDraftStore";

/**
 * Manages the boat list, selected boat, and selector open/closed state.
 *
 * @param {string|null} ownerId
 * @returns {{ boats, boatId, setBoatId, boatSelectorOpen, setBoatSelectorOpen }}
 */
export default function useBoatSelector(ownerId) {
  const [boats, setBoats] = useState([]);
  const boatId = useDraftStore((state) => state.newRequest.boatId);
  const boatSelectorOpen = useDraftStore(
    (state) => state.newRequest.boatSelectorOpen
  );
  const patchNewRequestDraft = usePatchNewRequestDraft();

  const setBoatId = useCallback(
    (nextBoatId) => {
      patchNewRequestDraft({ boatId: String(nextBoatId || "") });
    },
    [patchNewRequestDraft]
  );

  const setBoatSelectorOpen = useCallback(
    (nextValue) => {
      patchNewRequestDraft((draft) => ({
        boatSelectorOpen:
          typeof nextValue === "function"
            ? !!nextValue(draft.boatSelectorOpen)
            : !!nextValue,
      }));
    },
    [patchNewRequestDraft]
  );

  // Initial fetch when ownerId becomes available
  useEffect(() => {
    if (!ownerId) return;
    let alive = true;

    (async () => {
      try {
        const boatsArr = await getBoats(ownerId);
        if (!alive) return;
        const next = Array.isArray(boatsArr) ? boatsArr : [];
        setBoats(next);
        const nextBoatId =
          boatId && next.some((boat) => boat.id === boatId)
            ? boatId
            : next.length > 0
            ? next[0].id
            : "";
        setBoatId(nextBoatId);
      } catch (err) {
        console.error("[useBoatSelector] initial fetch error:", err);
      }
    })();

    return () => { alive = false; };
  }, [boatId, ownerId, setBoatId]);

  // Refresh on screen focus (e.g. after adding/editing a boat)
  useFocusEffect(
    useCallback(() => {
      if (!ownerId) return;
      let alive = true;

      (async () => {
        try {
          const boatsArr = await getBoats(ownerId);
          if (!alive) return;
          const next = Array.isArray(boatsArr) ? boatsArr : [];
          setBoats(next);
          const nextBoatId =
            next.length === 0
              ? ""
              : boatId && next.some((boat) => boat.id === boatId)
              ? boatId
              : next[0].id;
          setBoatId(nextBoatId);
        } catch (err) {
          console.error("[useBoatSelector] focus refresh error:", err);
        }
      })();

      return () => { alive = false; };
    }, [boatId, ownerId, setBoatId])
  );

  return { boats, boatId, setBoatId, boatSelectorOpen, setBoatSelectorOpen };
}
