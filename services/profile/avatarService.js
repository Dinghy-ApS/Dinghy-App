// services/profile/avatarService.js
import { supabase } from "../../supabase";
import { compressAvatar } from "../media/compress";

function extFromUri(uri = "") {
  const clean = String(uri).split("?")[0].split("#")[0];
  const m = clean.toLowerCase().match(/\.([a-z0-9]+)$/);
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
 * Returnerer:
 *  - avatar_path: "UID/avatar_1700000000.jpg"
 *  - avatar_url: public URL
 *  - avatar_updated_at: ISO (til cache-busting)
 */
export async function uploadAvatar({ uid, localUri }) {
  if (!uid) throw new Error("Mangler uid.");
  if (!localUri) throw new Error("Mangler billede.");

  // Resize to max 400px + quality 0.88 before upload
  const compressedUri = await compressAvatar(localUri);

  const ext = extFromUri(compressedUri);
  const contentType = contentTypeFromExt(ext);

  // ✅ unikt navn (undgår caching issues)
  const filename = `avatar_${Date.now()}.${ext}`;
  const avatar_path = `${uid}/${filename}`;

  const arrayBuffer = await uriToArrayBuffer(compressedUri);

  const { error: upErr } = await supabase.storage.from("avatars").upload(avatar_path, arrayBuffer, {
    upsert: false,
    contentType,
    cacheControl: "3600",
  });

  if (upErr) throw new Error(upErr.message);

  const { data } = supabase.storage.from("avatars").getPublicUrl(avatar_path);
  const avatar_url = data?.publicUrl || null;

  if (!avatar_url) throw new Error("Kunne ikke generere public URL.");

  const avatar_updated_at = new Date().toISOString();

  return { avatar_path, avatar_url, avatar_updated_at };
}

/**
 * Gem i auth.user_metadata (egen profil-visning).
 * Vi gemmer:
 * - avatar_url
 * - avatar_path
 * - avatar_updated_at (cache-busting)
 *
 * Returnerer opdateret user.
 */
export async function saveAvatarToUserMetadata({ avatar_path, avatar_url, avatar_updated_at }) {
  const payload = {
    avatar_updated_at: avatar_updated_at || new Date().toISOString(),
  };

  if (avatar_path) payload.avatar_path = avatar_path;
  if (avatar_url) payload.avatar_url = avatar_url;

  const { data, error } = await supabase.auth.updateUser({ data: payload });
  if (error) throw new Error(error.message);

  return data?.user || null;
}
