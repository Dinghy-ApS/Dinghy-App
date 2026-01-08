// services/providers/rpc.js
import { supabase } from "../../supabase";
import { normalizeSupabaseError } from "../_shared/utils";

export async function acceptBid(bidId) {
  const { data, error } = await supabase.rpc("accept_bid", { p_bid_id: bidId });
  if (error) throw normalizeSupabaseError(error, "Kunne ikke acceptere bud");
  return data;
}

export async function createConversationForRequest(requestId) {
  const { data, error } = await supabase.rpc("create_conversation_for_request", {
    p_request_id: requestId,
  });
  if (error) throw normalizeSupabaseError(error, "Kunne ikke oprette samtale");
  return data;
}
