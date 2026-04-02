// services/chat/messages.js
import { supabase } from "../../supabase";
import { toFunctionInvokeError } from "../_shared/utils";
import { mapMessageRow } from "./utils";

export async function sendMessage(conversationId, _senderId, text) {
  const t = String(text || "").trim();
  if (!conversationId) throw new Error("Mangler conversationId.");
  if (!t) return null;

  const { data, error } = await supabase.functions.invoke("chat-send-message", {
    body: { conversation_id: conversationId, text: t },
  });

  if (error) throw (await toFunctionInvokeError(error, "Kunne ikke sende besked"));
  // data indeholder message_id/notification_id/push info, men vi behøver ikke bruge det her
  return true;
}

export function listenMessages(conversationId, callback, errorCallback, { onDisconnect, onReconnect } = {}) {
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
    .subscribe((status) => {
      if (!alive) return;
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        onDisconnect?.();
        errorCallback?.(new Error("Chat-forbindelsen blev afbrudt"));
      } else if (status === "SUBSCRIBED") {
        onReconnect?.();
        // Re-fetch to catch any messages missed during disconnect
        fetchOnce();
      }
    });

  return () => {
    alive = false;
    try {
      supabase.removeChannel(channel);
    } catch {}
  };
}
