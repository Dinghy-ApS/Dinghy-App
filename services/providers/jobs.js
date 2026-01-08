// services/providers/jobs.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { normalizeSupabaseError } from "../_shared/utils";

export async function getProviderJobs(profileId, max = 100) {
  if (!profileId) return [];

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("provider_id", profileId)
    .order("created_at", { ascending: false })
    .limit(max);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente provider jobs");
  return data || [];
}

export async function listOpenServiceRequests(max = 200) {
  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("status", "open")
    .is("provider_id", null)
    .order("created_at", { ascending: false })
    .limit(max);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente åbne opgaver");
  return data || [];
}

export function listenOpenServiceRequests(onData, onError) {
  let active = true;

  const fetchOnce = async () => {
    try {
      const list = await listOpenServiceRequests(300);
      if (active) onData?.(list);
    } catch (e) {
      if (active) onError?.(e);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel("service_requests_open_feed")
    .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () => fetchOnce())
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        onError?.(new Error("Realtime channel fejl"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}

export function listenProviderJobs(profileId, onData, onError) {
  if (!profileId) return () => {};

  let active = true;

  const fetchOnce = async () => {
    try {
      const { data, error } = await supabase
        .from(T.serviceRequests)
        .select("*")
        .eq("provider_id", profileId)
        .order("updated_at", { ascending: false })
        .limit(500);

      if (error) throw error;
      if (active) onData?.(data || []);
    } catch (e) {
      if (active) onError?.(normalizeSupabaseError(e, "Kunne ikke hente jobs"));
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`service_requests_provider_${profileId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () => fetchOnce())
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        onError?.(new Error("Realtime channel fejl"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}
