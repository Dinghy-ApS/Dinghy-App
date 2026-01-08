// services/chat/messages.js
import { supabase } from "../../supabase";
import { throwIfError, mapMessageRow } from "./utils";

export async function sendMessage(conversationId, senderId, text) {
  const t = String(text || "").trim();
  if (!conversationId) throw new Error("Mangler conversationId.");
  if (!senderId) throw new Error("Du er ikke logget ind.");
  if (!t) return null;

  const { error } = await supabase.from("conversation_messages").insert({
    conversation_id: conversationId,
    sender_id: senderId,
    text: t,
  });

  throwIfError(error, "Kunne ikke sende besked");
  return true;
}

export function listenMessages(conversationId, callback, errorCallback) {
  if (!conversationId) return () => {};

  let alive = true;
  let current = [];

  const fetchOnce = async () => {
    try {
      const { data, error } = await supabase
        .from("conversation_messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      if (!alive) return;

      current = (data || []).map(mapMessageRow);
      callback?.(current);
    } catch (e) {
      if (!alive) return;
      errorCallback?.(e);
      callback?.([]);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`conversation_messages:${conversationId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "conversation_messages",
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        if (!alive) return;
        const row = mapMessageRow(payload.new);
        if (!row?.id) return;
        if (current.some((m) => m.id === row.id)) return;
        current = [...current, row];
        callback?.(current);
      }
    )
    .subscribe();

  return () => {
    alive = false;
    try {
      supabase.removeChannel(channel);
    } catch {}
  };
}
