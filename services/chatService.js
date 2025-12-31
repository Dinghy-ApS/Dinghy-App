// /services/chatService.js
import "react-native-get-random-values";
import { v4 as uuidv4 } from "uuid";
import { supabase } from "../supabase";

function throwIfError(error, fallback = "Ukendt fejl") {
  if (!error) return;
  throw new Error(error?.message || fallback);
}

function mapMessageRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    text: row.text,
    createdAt: row.created_at,
  };
}

async function getMyId() {
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data?.session?.user?.id ?? null;
}

/**
 * Find eksisterende conversation for (jobId + ownerId + providerId)
 * eller opret en ny + members.
 *
 * VIGTIGT:
 * - Vi genererer UUID selv og bruger IKKE .select() på insert,
 *   ellers kan SELECT-RLS blokere "returning representation"
 *   før members er indsat.
 */
export async function startConversation(jobId, ownerId, providerId) {
  if (!jobId || !ownerId || !providerId) {
    throw new Error("Mangler jobId, ownerId eller providerId.");
  }

  const me = await getMyId();
  if (!me) throw new Error("Ikke logget ind.");

  // Shared screen: kun en af parterne må oprette/åbne
  if (me !== ownerId && me !== providerId) {
    throw new Error("Du er ikke deltager i denne samtale.");
  }

  // 1) Find conversations for opgaven
  const { data: convs, error: cErr } = await supabase
    .from("conversations")
    .select("id")
    .eq("service_request_id", jobId);

  throwIfError(cErr, "Kunne ikke hente samtaler");

  const ids = (convs || []).map((c) => c.id);

  if (ids.length) {
    // 2) Find den conversation der har både ownerId + providerId
    const { data: members, error: mErr } = await supabase
      .from("conversation_members")
      .select("conversation_id, profile_id")
      .in("conversation_id", ids);

    throwIfError(mErr, "Kunne ikke hente deltagere");

    const byConv = new Map(); // convId -> Set(profile_id)
    for (const r of members || []) {
      if (!byConv.has(r.conversation_id)) byConv.set(r.conversation_id, new Set());
      byConv.get(r.conversation_id).add(r.profile_id);
    }

    for (const [convId, set] of byConv.entries()) {
      if (set.has(ownerId) && set.has(providerId)) return convId;
    }
  }

  // 3) Opret ny conversation med client-generated id (undgår RLS/select-return problem)
  const conversationId = uuidv4();

  const { error: insErr } = await supabase.from("conversations").insert({
    id: conversationId,
    service_request_id: jobId,
  });

  throwIfError(insErr, "Kunne ikke oprette samtale");

  // 4) Indsæt members (først mig, så den anden) -> spiller godt med RLS
  const myRole = me === ownerId ? "owner" : "provider";
  const otherId = me === ownerId ? providerId : ownerId;
  const otherRole = otherId === ownerId ? "owner" : "provider";

  const { error: m1 } = await supabase.from("conversation_members").insert({
    conversation_id: conversationId,
    profile_id: me,
    role: myRole,
  });
  throwIfError(m1, "Kunne ikke tilføje dig til samtalen");

  const { error: m2 } = await supabase.from("conversation_members").insert({
    conversation_id: conversationId,
    profile_id: otherId,
    role: otherRole,
  });
  throwIfError(m2, "Kunne ikke tilføje den anden deltager");

  return conversationId;
}

/** Send en besked */
export async function sendMessage(conversationId, senderId, text) {
  const t = String(text || "").trim();
  if (!conversationId) throw new Error("Mangler conversationId.");
  if (!senderId) throw new Error("Du er ikke logget ind.");
  if (!t) return null;

  // Vi undgår også .select() for at minimere RLS "returning"-problemer
  const { error } = await supabase.from("conversation_messages").insert({
    conversation_id: conversationId,
    sender_id: senderId,
    text: t,
  });

  throwIfError(error, "Kunne ikke sende besked");
  return true;
}

/**
 * Live-lyt til beskeder i en conversation.
 * callback(rows) får en array af beskeder (ascending).
 */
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
    .subscribe((status) => {
      // ✅ super vigtigt at se den her som "SUBSCRIBED"
    });

  return () => {
    alive = false;
    try {
      supabase.removeChannel(channel);
    } catch {}
  };
}


// ✅ Conversations list (ProviderMessagesHomeScreen / OwnerMessagesHomeScreen)
export async function fetchConversationsForUser(userId) {
  if (!userId) return [];

  const { data, error } = await supabase.rpc("get_conversation_list", {
    p_user: userId,
  });

  throwIfError(error, "Kunne ikke hente samtaler");

    return (data || []).map((r) => ({
    id: r.conversation_id,
    jobId: r.job_id,
    createdAt: r.created_at,
    serviceName: r.service_name || null,
    lastMessage: r.last_message || "",
    lastMessageAt: r.last_message_at || null,
    lastSenderId: r.last_sender_id || null,
  }));
}
