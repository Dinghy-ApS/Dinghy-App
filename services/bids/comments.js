// services/bids/comments.js
import { supabase } from "../../supabase";

export async function getBidComments(bidId) {
  if (!bidId) return [];

  const { data, error } = await supabase
    .from("bid_comments")
    .select("*")
    .eq("bid_id", bidId)
    .order("created_at", { ascending: true });

  if (error) throw error;

  const comments = data || [];
  if (!comments.length) return [];

  const authorIds = [...new Set(comments.map((c) => c.author_id))];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in("id", authorIds);

  const nameMap = {};
  for (const p of profiles || []) {
    nameMap[p.id] = String(p.full_name || "").trim();
  }

  return comments.map((c) => ({
    ...c,
    authorName:
      nameMap[c.author_id] ||
      (c.author_role === "mechanic" ? "Mekaniker" : "Bådejer"),
  }));
}

export async function addBidComment(bidId, requestId, message, authorRole) {
  if (!bidId || !requestId || !String(message || "").trim()) {
    throw new Error("Mangler data.");
  }

  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();
  if (userErr || !user?.id) throw new Error("Ikke logget ind.");

  const { data, error } = await supabase
    .from("bid_comments")
    .insert({
      bid_id: bidId,
      request_id: requestId,
      author_id: user.id,
      author_role: authorRole,
      message: String(message).trim(),
    })
    .select("*")
    .single();

  if (error) throw error;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  const comment = {
    ...data,
    authorName:
      String(profile?.full_name || "").trim() ||
      (authorRole === "mechanic" ? "Mekaniker" : "Bådejer"),
  };

  supabase.functions
    .invoke("notify-bid-comment", { body: { comment_id: data.id } })
    .catch((e) => {
      console.warn("[addBidComment] notification failed:", e?.message);
    });

  return comment;
}

export function listenBidComments(bidId, callback, errorCallback) {
  if (!bidId) return () => {};

  const channel = supabase
    .channel(`bid_comments:${bidId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "bid_comments",
        filter: `bid_id=eq.${bidId}`,
      },
      (payload) => callback(payload.new)
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        errorCallback?.(new Error("Bud-kommentar forbindelsen blev afbrudt"));
      }
    });

  return () => supabase.removeChannel(channel);
}
