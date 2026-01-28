// services/profile/avatarService.js
import { supabase } from "../../supabase";

function extFromUri(uri = "") {
  const m = String(uri).toLowerCase().match(/\.([a-z0-9]+)(\?|#|$)/);
  const ext = m?.[1] || "jpg";
  if (ext === "jpeg") return "jpg";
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
  const ab = await new Response(blob).arrayBuffer();
  return ab;
}

/**
 * Uploader avatar til bucket "avatars" under folder = uid.
 * Returnerer { path, publicUrl } hvor path er fx "UID/1700000000.jpg"
 */
export async function uploadAvatar({ uid, localUri }) {
  if (!uid) throw new Error("Mangler uid.");
  if (!localUri) throw new Error("Mangler billede.");

  const ext = extFromUri(localUri);
  const contentType = contentTypeFromExt(ext);

  const filename = `avatar_${Date.now()}.${ext}`;
  const path = `${uid}/${filename}`;

  const arrayBuffer = await uriToArrayBuffer(localUri);

  const { error: upErr } = await supabase.storage
    .from("avatars")
    .upload(path, arrayBuffer, {
      upsert: true,
      contentType,
      cacheControl: "3600",
    });

  if (upErr) throw new Error(upErr.message);

  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  const publicUrl = data?.publicUrl || null;

  if (!publicUrl) throw new Error("Kunne ikke generere public URL.");

  return { path, publicUrl };
}

/**
 * Gem i auth.user_metadata (kun til egen profil-visning).
 * Vi gemmer både path + url for convenience.
 */
export async function saveAvatarToUserMetadata({ avatar_path, avatar_url }) {
  const payload = {};
  if (avatar_path) payload.avatar_path = avatar_path;
  if (avatar_url) payload.avatar_url = avatar_url;

  const { error } = await supabase.auth.updateUser({ data: payload });
  if (error) throw new Error(error.message);
}
