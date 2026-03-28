// components/boatowners/requests/newRequest/useBoatSelector.js
import { useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  const queryClient = useQueryClient();

  const { data: boats = [] } = useQuery({
    queryKey: ["ownerBoats", ownerId],
    queryFn: () => getBoats(ownerId),
    enabled: !!ownerId,
    staleTime: 5 * 60 * 1000,
  });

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

  // Auto-select first boat when boats load and no valid selection exists
  useEffect(() => {
    if (!boats.length) return;
    if (boatId && boats.some((b) => b.id === boatId)) return;
    setBoatId(boats[0].id);
  }, [boats, boatId, setBoatId]);

  // Invalidate on focus so a newly added boat appears immediately
  useFocusEffect(
    useCallback(() => {
      if (ownerId) queryClient.invalidateQueries({ queryKey: ["ownerBoats", ownerId] });
    }, [ownerId, queryClient])
  );

  return { boats, boatId, setBoatId, boatSelectorOpen, setBoatSelectorOpen };
}
