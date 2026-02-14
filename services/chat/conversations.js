// services/chat/conversations.js
import "react-native-get-random-values";
import { v4 as uuidv4 } from "uuid";
import { supabase } from "../../supabase";
import { throwIfError, getMyId } from "./utils";

function pickAvatar(row) {
  const r = row && typeof row === "object" ? row : {};
  return (
    r.avatar_url ??
    r.avatarUrl ??
    r.avatar_path ??
    r.avatarPath ??
    r.avatar_key ??
    r.avatarKey ??
    r.profile_image ??
    r.profileImage ??
    r.profile_image_url ??
    r.profileImageUrl ??
    r.image_url ??
    r.imageUrl ??
    r.photo_url ??
    r.photoUrl ??
    r.picture_url ??
    r.pictureUrl ??
    r.picture ??
    r.photo ??
    r.image ??
    null
  );
}

export async function startConversation(jobId, ownerId, providerId) {
  if (!jobId || !ownerId || !providerId) throw new Error("Mangler jobId, ownerId eller providerId.");

  const me = await getMyId();
  if (!me) throw new Error("Ikke logget ind.");
  if (me !== ownerId && me !== providerId) throw new Error("Du er ikke deltager i denne samtale.");

  const { data: convs, error: cErr } = await supabase
    .from("conversations")
    .select("id")
    .eq("service_request_id", jobId);

  throwIfError(cErr, "Kunne ikke hente samtaler");
  const ids = (convs || []).map((c) => c.id);

  if (ids.length) {
    const { data: members, error: mErr } = await supabase
      .from("conversation_members")
      .select("conversation_id, profile_id")
      .in("conversation_id", ids);

    throwIfError(mErr, "Kunne ikke hente deltagere");

    const byConv = new Map();
    for (const r of members || []) {
      if (!byConv.has(r.conversation_id)) byConv.set(r.conversation_id, new Set());
      byConv.get(r.conversation_id).add(r.profile_id);
    }

    for (const [convId, set] of byConv.entries()) {
      if (set.has(ownerId) && set.has(providerId)) return convId;
    }
  }

  const conversationId = uuidv4();

  const { error: insErr } = await supabase.from("conversations").insert({
    id: conversationId,
    service_request_id: jobId,
  });
  throwIfError(insErr, "Kunne ikke oprette samtale");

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

export async function fetchConversationsForUser(userId) {
  if (!userId) return [];

  const { data, error } = await supabase.rpc("get_conversation_list", {
    p_user: userId,
  });

  throwIfError(error, "Kunne ikke hente samtaler");

  const rows = (data || []).map((r) => ({
    id: r.conversation_id,
    jobId: r.job_id,
    createdAt: r.created_at,

    serviceName: r.service_name || null,

    // ✅ NYT: modpart
    otherId: r.other_profile_id || null,
    otherName: r.other_full_name || null,
    otherRole: r.other_role || null,
    otherAvatar: null,

    lastMessage: r.last_message || "",
    lastMessageAt: r.last_message_at || null,
    lastSenderId: r.last_sender_id || null,

    // ✅ NYT: hjælper senderPrefix + unread
    lastSenderRole: r.last_sender_role || null,
    lastReadAt: r.last_read_at || null,
    unreadCount: Number(r.unread_count || 0),
  }));

  const otherIds = Array.from(
    new Set(
      rows
        .map((r) => (r?.otherId ? String(r.otherId) : null))
        .filter(Boolean)
    )
  );

  if (!otherIds.length) return rows;

  try {
    const { data: profiles, error: pErr } = await supabase
      .from("profiles")
      .select("*")
      .in("id", otherIds);

    if (pErr || !Array.isArray(profiles)) return rows;

    const byId = new Map(
      profiles
        .filter((p) => p?.id)
        .map((p) => [String(p.id), p])
    );

    return rows.map((row) => {
      const prof = row?.otherId ? byId.get(String(row.otherId)) : null;
      return {
        ...row,
        otherName: row.otherName || prof?.full_name || null,
        otherAvatar: pickAvatar(prof),
      };
    });
  } catch {
    return rows;
  }
}
