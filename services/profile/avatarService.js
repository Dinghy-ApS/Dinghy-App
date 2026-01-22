import { supabase } from "../../supabase";
import * as FileSystem from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";

const BUCKET = "avatars";

/** Base64 -> Uint8Array */
function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** ✅ Convert ALWAYS to JPG so it never “disappears” */
async function normalizeToJpeg(localUri) {
  const out = await ImageManipulator.manipulateAsync(
    localUri,
    [{ resize: { width: 720 } }], // nice size for avatars
    {
      compress: 0.85,
      format: ImageManipulator.SaveFormat.JPEG,
    }
  );

  return out?.uri || localUri;
}

export async function uploadAvatar({ uid, localUri }) {
  if (!uid) throw new Error("Missing uid");
  if (!localUri) throw new Error("Missing localUri");

  // ✅ Convert to JPG first
  const jpegUri = await normalizeToJpeg(localUri);

  // ✅ Read file safely (works on iOS + Android)
  const base64 = await FileSystem.readAsStringAsync(jpegUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const fileBytes = base64ToUint8Array(base64);

  // ✅ Always same path (super clean)
  const filePath = `${uid}/avatar.jpg`;

  const { error: upErr } = await supabase.storage.from(BUCKET).upload(filePath, fileBytes, {
    contentType: "image/jpeg",
    upsert: true,
  });

  if (upErr) throw upErr;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
  const url = data?.publicUrl || null;
  if (!url) throw new Error("Could not get public URL");

  // ✅ cache-bust
  return `${url}?t=${Date.now()}`;
}

export async function saveAvatarToUserMetadata(avatarUrl) {
  const { error } = await supabase.auth.updateUser({
    data: { avatar_url: avatarUrl },
  });

  if (error) throw error;
  return true;
}
