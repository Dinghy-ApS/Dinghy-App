// components/boatowners/requests/newRequest/useBoatSelector.js
import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";

import { getBoats } from "../../../../services/boatsService";

/**
 * Manages the boat list, selected boat, and selector open/closed state.
 *
 * @param {string|null} ownerId
 * @returns {{ boats, boatId, setBoatId, boatSelectorOpen, setBoatSelectorOpen }}
 */
export default function useBoatSelector(ownerId) {
  const [boats, setBoats] = useState([]);
  const [boatId, setBoatId] = useState("");
  const [boatSelectorOpen, setBoatSelectorOpen] = useState(false);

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
        setBoatId((prev) => {
          if (prev && next.some((b) => b.id === prev)) return prev;
          return next.length > 0 ? next[0].id : "";
        });
      } catch (err) {
        console.error("[useBoatSelector] initial fetch error:", err);
      }
    })();

    return () => { alive = false; };
  }, [ownerId]);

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
          setBoatId((prev) => {
            if (next.length === 0) return "";
            if (prev && next.some((b) => b.id === prev)) return prev;
            return next[0].id;
          });
        } catch (err) {
          console.error("[useBoatSelector] focus refresh error:", err);
        }
      })();

      return () => { alive = false; };
    }, [ownerId])
  );

  return { boats, boatId, setBoatId, boatSelectorOpen, setBoatSelectorOpen };
}
