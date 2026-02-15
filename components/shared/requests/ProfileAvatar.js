import React, { useEffect, useMemo, useState } from "react";
import { View, Text, Image } from "react-native";
import { supabase } from "../../../supabase";

function isRemoteUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("http://") || s.startsWith("https://");
}
function isLocalFileUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("file://");
}
function isDataUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("data:image/");
}

function normalizeAvatarPath(raw) {
  const s = String(raw || "").trim().replace(/^\/+/, "");
  if (!s) return null;

  // hvis der ligger en gammel værdi som "avatars/uid/file.jpg"
  if (s.startsWith("avatars/")) return s.replace(/^avatars\//, "");

  return s;
}

function initialsFromName(name) {
  const str = String(name || "").trim();
  if (!str) return "M";
  const parts = str.split(" ").filter(Boolean);
  const chars = parts
    .slice(0, 2)
    .map((x) => x?.[0]?.toUpperCase())
    .filter(Boolean);
  return chars.join("") || "M";
}

const URI_CACHE = new Map();
const URI_WARNED = new Set();

export default function ProfileAvatar({
  value,
  name,
  containerStyle,
  imageStyle,
  textStyle,
  placeholderText,
}) {
  const raw = useMemo(() => (value ? String(value).trim() : ""), [value]);
  const [uri, setUri] = useState(null);

  useEffect(() => {
    let alive = true;

    (async () => {
      if (!raw) {
        if (alive) setUri(null);
        return;
      }

      if (isRemoteUrl(raw) || isLocalFileUrl(raw) || isDataUrl(raw)) {
        if (alive) setUri(raw);
        return;
      }

      const path = normalizeAvatarPath(raw);
      if (!path) {
        if (alive) setUri(null);
        return;
      }

      if (URI_CACHE.has(path)) {
        if (alive) setUri(URI_CACHE.get(path));
        return;
      }

      let resolved = null;

      // Først: prøv signed URL (virker også hvis bucket er private).
      try {
        const { data: signedData, error: signedErr } = await supabase.storage
          .from("avatars")
          .createSignedUrl(path, 60 * 60 * 24 * 7); // 7 dage

        if (!signedErr && signedData?.signedUrl) {
          resolved = signedData.signedUrl;
        } else if (signedErr && !URI_WARNED.has(path)) {
          URI_WARNED.add(path);
          console.warn("[ProfileAvatar] createSignedUrl failed:", signedErr?.message || signedErr);
          console.warn("[ProfileAvatar] path:", path);
        }
      } catch {
        // fallback nedenfor
      }

      // Fallback: public URL (hvis bucket er public)
      if (!resolved) {
        const { data } = supabase.storage.from("avatars").getPublicUrl(path);
        resolved = data?.publicUrl || null;
        if (!resolved && !URI_WARNED.has(path)) {
          URI_WARNED.add(path);
          console.warn("[ProfileAvatar] could not resolve URL for path:", path);
        }
      }

      URI_CACHE.set(path, resolved);
      if (alive) setUri(resolved);
    })();

    return () => {
      alive = false;
    };
  }, [raw]);

  const initials = useMemo(
    () => placeholderText || initialsFromName(name),
    [placeholderText, name]
  );

  return (
    <View style={containerStyle}>
      {uri ? (
        <Image source={{ uri }} style={imageStyle} resizeMode="cover" />
      ) : (
        <Text style={textStyle}>{initials}</Text>
      )}
    </View>
  );
}
