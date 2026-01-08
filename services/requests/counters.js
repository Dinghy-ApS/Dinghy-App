// services/requests/counters.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { throwIfError } from "./helpers";
import { addBid } from "./bids";

export async function addBidAndUpdateCount(jobId, providerId, price, message) {
  await addBid(jobId, providerId, price, message);

  const { data: row, error: readErr } = await supabase
    .from(T.serviceRequests)
    .select("bids_count")
    .eq("id", jobId)
    .maybeSingle();

  throwIfError(readErr, "Kunne ikke opdatere bidsCount");

  const next = (row?.bids_count ?? 0) + 1;

  const { error: upErr } = await supabase.from(T.serviceRequests).update({ bids_count: next }).eq("id", jobId);
  throwIfError(upErr, "Kunne ikke opdatere bidsCount");
}

export async function decrementBidsCount(jobId, by = 1) {
  const dec = Math.max(1, Math.abs(Number(by) || 1));

  const { data: row, error: readErr } = await supabase
    .from(T.serviceRequests)
    .select("bids_count")
    .eq("id", jobId)
    .maybeSingle();

  throwIfError(readErr, "Kunne ikke opdatere bidsCount");

  const next = Math.max(0, (row?.bids_count ?? 0) - dec);

  const { error: upErr } = await supabase.from(T.serviceRequests).update({ bids_count: next }).eq("id", jobId);
  throwIfError(upErr, "Kunne ikke opdatere bidsCount");
}
