// services/servicebook/realtime.js
import { supabase } from "../../supabase";
import { listServiceBookEntries } from "./entries";

/**
 * Subscribe to realtime changes on `service_entries` for a given boat.
 * Fires callback immediately with current data, then re-fires on any INSERT/UPDATE/DELETE.
 * Returns an unsubscribe function.
 */
export function listenServiceEntries(boatId, ownerId, callback, errorCallback) {
  if (!boatId) return () => {};

  let active = true;

  const fetchOnce = async () => {
    try {
      const list = await listServiceBookEntries({ boatId, ownerId });
      if (active) callback?.(list);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`service_entries_boat_${boatId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "service_entries", filter: `boat_id=eq.${boatId}` },
      () => fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl (service_entries)"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}
