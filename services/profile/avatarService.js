// services/profile/avatarService.js
import { supabase } from "../../supabase";

function extFromUri(uri = "") {
  const m = String(uri).toLowerCase().match(/\.([a-z0-9]+)(\?|#|$)/);
  const ext = (m?.[1] || "jpg").toLowerCase();
  if (ext === "jpeg") return "jpg";
  if (!["jpg", "png", "webp", "heic"].includes(ext)) return "jpg";
  return ext;
}

function contentTypeFromExt(ext) {
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "heic") return "image/heic";
  return "image/jpeg";
}

async function uriToArrayBuffer(uri) {
  const res = await fetch(uri);
  if (!res.ok) throw new Error("Kunne ikke læse billedfilen.");
  const blob = await res.blob();
  return await new Response(blob).arrayBuffer();
}

/**
 * Uploader avatar til bucket "avatars" under folder = uid.
 * Returnerer { avatar_path, avatar_url } hvor avatar_path er fx "UID/avatar_1700000000.jpg"
 */
export async function uploadAvatar({ uid, localUri }) {
  if (!uid) throw new Error("Mangler uid.");
  if (!localUri) throw new Error("Mangler billede.");

  const ext = extFromUri(localUri);
  const contentType = contentTypeFromExt(ext);

  // ✅ unikt navn så caching ikke bider jer
  const filename = `avatar_${Date.now()}.${ext}`;
  const avatar_path = `${uid}/${filename}`;

  const arrayBuffer = await uriToArrayBuffer(localUri);

  const { error: upErr } = await supabase.storage
    .from("avatars")
    .upload(avatar_path, arrayBuffer, {
      upsert: true,
      contentType,
      cacheControl: "3600",
    });

  if (upErr) throw new Error(upErr.message);

  const { data } = supabase.storage.from("avatars").getPublicUrl(avatar_path);
  const avatar_url = data?.publicUrl || null;

  if (!avatar_url) throw new Error("Kunne ikke generere public URL.");

  return { avatar_path, avatar_url };
}

/**
 * Gem i auth.user_metadata (kun til egen profil-visning).
 * Vi gemmer:
 * - avatar_url (public URL)
 * - avatar_path (storage path)
 * - avatar_updated_at (til cache-busting)
 *
 * Returnerer den opdaterede user (så UI kan opdatere uden reload).
 */
export async function saveAvatarToUserMetadata({ avatar_path, avatar_url }) {
  const payload = {
    avatar_updated_at: new Date().toISOString(),
  };

  if (avatar_path) payload.avatar_path = avatar_path;
  if (avatar_url) payload.avatar_url = avatar_url;

  const { data, error } = await supabase.auth.updateUser({ data: payload });
  if (error) throw new Error(error.message);

  // supabase-js v2 giver typisk user i data.user
  return data?.user || null;
}
