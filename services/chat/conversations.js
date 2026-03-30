// services/chat/conversations.js
import "react-native-get-random-values";
import { v4 as uuidv4 } from "uuid";
import { supabase } from "../../supabase";
import { throwIfError, getMyId } from "./utils";

function pickAvatar(row) {
  const r = row && typeof row === "object" ? row : {};
  return (
    r.other_avatar ??
    r.otherAvatar ??
    r.other_avatar_url ??
    r.otherAvatarUrl ??
    r.other_avatar_path ??
    r.otherAvatarPath ??
    r.other_profile_image ??
    r.otherProfileImage ??
    r.other_profile_image_url ??
    r.otherProfileImageUrl ??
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
    jobStatus: r.job_status || null,

    // ✅ NYT: modpart
    otherId: r.other_profile_id || null,
    otherName: r.other_full_name || null,
    otherRole: r.other_role || null,
    otherAvatar: pickAvatar(r),

    lastMessage: r.last_message || "",
    lastMessageAt: r.last_message_at || null,
    lastSenderId: r.last_sender_id || null,

    // ✅ NYT: hjælper senderPrefix + unread
    lastSenderRole: r.last_sender_role || null,
    lastReadAt: r.last_read_at || null,
    unreadCount: Number(r.unread_count || 0),
  }));

  // Preferér unread-counts fra notifications (matcher jeres aktuelle schema).
  // Så virker "Ikke sete" uden last_read_at i conversation_members.
  try {
    const { data: unreadRows, error: unreadErr } = await supabase
      .from("notifications")
      .select("id, data")
      .eq("user_id", userId)
      .eq("type", "chat_message")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(1000);

    if (!unreadErr) {
      const unreadByConv = new Map();

      for (const n of unreadRows || []) {
        const d = n?.data && typeof n.data === "object" ? n.data : null;
        const convId = String(d?.conversation_id || d?.conversationId || "").trim();
        if (!convId) continue;
        unreadByConv.set(convId, (unreadByConv.get(convId) || 0) + 1);
      }

      for (const row of rows) {
        const convId = String(row?.id || "");
        const count = Number(unreadByConv.get(convId) || 0);
        row.unreadCount = count;
        row.unread_count = count;
        row.unread = count;
      }
    }
  } catch {
    // fallback til RPC-felter
  }

  // Fallback 1: nogle RPC-varianter returnerer ikke other_profile_id.
  // Hent modpart direkte fra conversation_members.
  const needsOtherId = rows.filter((r) => !r.otherId);
  if (needsOtherId.length) {
    const convIds = Array.from(new Set(needsOtherId.map((r) => String(r.id)).filter(Boolean)));
    try {
      const { data: members } = await supabase
        .from("conversation_members")
        .select("conversation_id,profile_id,role")
        .in("conversation_id", convIds);

      const byConv = new Map();
      for (const m of members || []) {
        const cid = String(m?.conversation_id || "");
        if (!cid) continue;
        if (!byConv.has(cid)) byConv.set(cid, []);
        byConv.get(cid).push(m);
      }

      for (const row of rows) {
        if (row.otherId) continue;
        const arr = byConv.get(String(row.id)) || [];
        const other = arr.find((m) => String(m?.profile_id || "") !== String(userId));
        if (!other) continue;
        row.otherId = other.profile_id || null;
        if (!row.otherRole && other.role) row.otherRole = other.role;
      }
    } catch {
      // fortsæt til næste fallback
    }
  }

  // Fallback 2: udled modpart ud fra job + rolle.
  const stillMissingOtherId = rows.filter((r) => !r.otherId && r.jobId && r.otherRole);
  if (stillMissingOtherId.length) {
    const jobIds = Array.from(new Set(stillMissingOtherId.map((r) => String(r.jobId))));
    try {
      const { data: jobs } = await supabase
        .from("service_requests")
        .select("id,owner_id,provider_id,accepted_provider_id")
        .in("id", jobIds);

      const byJobId = new Map((jobs || []).map((j) => [String(j.id), j]));
      for (const row of rows) {
        if (row.otherId || !row.jobId || !row.otherRole) continue;
        const j = byJobId.get(String(row.jobId));
        if (!j) continue;
        const providerId = j.accepted_provider_id || j.provider_id || null;
        row.otherId =
          row.otherRole === "provider"
            ? providerId
            : row.otherRole === "owner"
            ? j.owner_id || null
            : null;
      }
    } catch {
      // ignore - vi fortsætter med de data vi har
    }
  }

  const otherIds = Array.from(
    new Set(
      rows
        .map((r) => (r?.otherId ? String(r.otherId) : null))
        .filter(Boolean)
    )
  );

  if (!otherIds.length) return rows;

  try {
    const [
      { data: profiles, error: pErr },
      { data: providers, error: prErr },
      { data: owners, error: oErr },
    ] = await Promise.all([
      supabase.from("profiles").select("*").in("id", otherIds),
      supabase.from("providers").select("*").in("profile_id", otherIds),
      supabase.from("owners").select("*").in("profile_id", otherIds),
    ]);

    if (pErr && prErr && oErr) return rows;

    const profileById = new Map(
      (profiles || [])
        .filter((p) => p?.id)
        .map((p) => [String(p.id), p])
    );

    const providerById = new Map(
      (providers || [])
        .filter((p) => p?.profile_id)
        .map((p) => [String(p.profile_id), p])
    );
    const ownerById = new Map(
      (owners || [])
        .filter((o) => o?.profile_id)
        .map((o) => [String(o.profile_id), o])
    );

    return rows.map((row) => {
      const id = row?.otherId ? String(row.otherId) : null;
      const prof = id ? profileById.get(id) : null;
      const prov = id ? providerById.get(id) : null;
      const own = id ? ownerById.get(id) : null;

      const fallbackName =
        row?.otherRole === "provider"
          ? prov?.company_name || prof?.full_name || own?.org_name || null
          : prof?.full_name || own?.org_name || prov?.company_name || null;

      return {
        ...row,
        otherName: row.otherName || fallbackName,
        otherAvatar: pickAvatar(prov) || pickAvatar(own) || pickAvatar(prof) || null,
      };
    });
  } catch {
    return rows;
  }
}

export async function markConversationRead(conversationId, userId) {
  const convId = String(conversationId || "").trim();
  if (!convId) return false;

  const me = String(userId || "").trim() || (await getMyId());
  if (!me) return false;

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: now })
    .eq("user_id", me)
    .eq("type", "chat_message")
    .is("read_at", null)
    .eq("data->>conversation_id", convId);

  if (error) throw error;
  return true;
}
