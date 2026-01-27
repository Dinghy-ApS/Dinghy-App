// services/profile/avatarService.js
import { supabase } from "../../supabase";
import * as FileSystem from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";

const BUCKET = "avatars";

/**
 * Sørger for at vi har en file:// URI (nogle Android devices kan give content://)
 */
async function ensureFileUri(uri) {
  if (!uri) return uri;
  if (uri.startsWith("file://")) return uri;

  // Hvis content://, så kopier til cache og brug file://
  if (uri.startsWith("content://")) {
    const dest = FileSystem.cacheDirectory + `avatar-${Date.now()}.jpg`;
    await FileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  }

  return uri;
}

/**
 * Normaliser til JPEG og resize (bedre performance + ensartet contentType)
 */
async function normalizeToJpeg(localUri) {
  const safeUri = await ensureFileUri(localUri);

  const out = await ImageManipulator.manipulateAsync(
    safeUri,
    [{ resize: { width: 720 } }],
    {
      compress: 0.85,
      format: ImageManipulator.SaveFormat.JPEG,
    }
  );

  return out?.uri || safeUri;
}

/**
 * Upload avatar til Supabase Storage og returnér public URL (cache-busted)
 */
export async function uploadAvatar({ uid, localUri }) {
  if (!uid) throw new Error("Missing uid");
  if (!localUri) throw new Error("Missing localUri");

  const jpegUri = await normalizeToJpeg(localUri);

  const resp = await fetch(jpegUri);
  if (!resp.ok) throw new Error("Could not read image data");

  const arrayBuffer = await resp.arrayBuffer();
  const fileData = new Uint8Array(arrayBuffer);

  const filePath = `${uid}/avatar.jpg`;

  const { error: upErr } = await supabase.storage.from(BUCKET).upload(filePath, fileData, {
    upsert: true,
    contentType: "image/jpeg",
    cacheControl: "3600",
  });

  if (upErr) {
    console.log("UPLOAD ERROR:", upErr);
    throw new Error(upErr.message || "Upload failed");
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
  const url = data?.publicUrl || null;
  if (!url) throw new Error("Could not get public URL");

  return `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
}

/**
 * Gem avatar url på auth.user_metadata
 * Returnerer den opdaterede user (praktisk til UI)
 */
export async function saveAvatarToUserMetadata(avatarUrl) {
  const { data, error } = await supabase.auth.updateUser({
    data: { avatar_url: avatarUrl },
  });

  if (error) throw new Error(error.message || "Could not update user metadata");
  return data?.user || null;
}
