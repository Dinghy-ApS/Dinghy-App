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
  let channel = null;
  let retryTimer = null;
  let attempt = 0;

  const backoffMs = (n) => Math.min(30000, 1000 * Math.pow(2, n)); // 1s,2s,4s... max 30s

  const fetchOnce = async () => {
    try {
      const list = await listOpenServiceRequests(300);
      if (active) onData?.(list);
    } catch (e) {
      if (active) onError?.(e);
    }
  };

  const stop = () => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    if (channel) supabase.removeChannel(channel);
    channel = null;
  };

  const start = () => {
    if (!active) return;

    stop();

    channel = supabase
      .channel("service_requests_open_feed")
      .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () => fetchOnce())
      .subscribe((status) => {
        if (!active) return;

        if (status === "SUBSCRIBED") {
          attempt = 0;
          return;
        }

        // ✅ Ikke fatal: prøv igen med backoff
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          const delay = backoffMs(attempt);
          attempt = Math.min(attempt + 1, 6);

          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            if (!active) return;
            fetchOnce();
            start();
          }, delay);
        }
      });
  };

  fetchOnce();
  start();

  return () => {
    active = false;
    stop();
  };
}

export function listenProviderJobs(profileId, onData, onError) {
  if (!profileId) return () => {};

  let active = true;
  let channel = null;
  let retryTimer = null;
  let attempt = 0;

  const backoffMs = (n) => Math.min(30000, 1000 * Math.pow(2, n)); // 1s,2s,4s... max 30s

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
      // ✅ Fetch-fejl må gerne bubble op (fx internet nede), men ikke “CHANNEL_ERROR”
      if (active) onError?.(normalizeSupabaseError(e, "Kunne ikke hente jobs"));
    }
  };

  const stop = () => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    if (channel) supabase.removeChannel(channel);
    channel = null;
  };

  const start = () => {
    if (!active) return;

    stop();

    channel = supabase
      .channel(`service_requests_provider_${profileId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () => fetchOnce())
      .subscribe((status) => {
        if (!active) return;

        if (status === "SUBSCRIBED") {
          attempt = 0;
          return;
        }

        // ✅ VIGTIGT: vi sætter IKKE jeres UI i fejlstate ved realtime status-problemer
        // Vi forsøger bare at reconnecte.
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          const delay = backoffMs(attempt);
          attempt = Math.min(attempt + 1, 6);

          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            if (!active) return;
            fetchOnce();
            start();
          }, delay);
        }
      });
  };

  fetchOnce();
  start();

  return () => {
    active = false;
    stop();
  };
}
