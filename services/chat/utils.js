// services/chat/utils.js
import { supabase } from "../../supabase";

export function throwIfError(error, fallback = "Ukendt fejl") {
  if (!error) return;
  throw new Error(error?.message || fallback);
}

export function mapMessageRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    text: row.text,
    createdAt: row.created_at,
  };
}

export async function getMyId() {
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data?.session?.user?.id ?? null;
}
