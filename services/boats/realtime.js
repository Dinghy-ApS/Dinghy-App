// services/boats/realtime.js
import { supabase } from "../../supabase";
import { getBoats } from "./crud";

/**
 * Subscribe to realtime changes on the `boats` table for a given owner.
 * Fires callback immediately with current data, then re-fires on any INSERT/UPDATE/DELETE.
 * Returns an unsubscribe function.
 */
export function listenBoats(ownerId, callback, errorCallback) {
  if (!ownerId) return () => {};

  let active = true;

  const fetchOnce = async () => {
    try {
      const list = await getBoats(ownerId);
      if (active) callback?.(list);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`boats_owner_${ownerId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "boats", filter: `owner_id=eq.${ownerId}` },
      () => fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl (boats)"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}
