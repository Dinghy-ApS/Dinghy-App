// components/shared/requests/RequestImage.js
import React, { useEffect, useMemo, useState } from "react";
import { View, Text, Image, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { resolveRequestImageUri } from "../../../services/requestsService";

function isRemoteUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("http://") || s.startsWith("https://");
}

function isLocalFileUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("file://");
}

// Hvis du nogensinde får "data:image/..." base64
function isDataUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("data:image/");
}

function looksLikeStoragePath(v) {
  // Supabase keys plejer at være "folder/file.jpg" eller "requests/xxx.png"
  const s = String(v || "").trim();
  if (!s) return false;
  if (isRemoteUrl(s) || isLocalFileUrl(s) || isDataUrl(s)) return false;
  return true;
}

function isObjectNotFoundError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return (
    msg.includes("object not found") ||
    msg.includes("not found") ||
    msg.includes("404")
  );
}

export default function RequestImage({
  value,
  imageStyle,
  placeholderStyle,
  placeholderText = "Dinghy",
  resizeMode = "cover",
}) {
  const raw = useMemo(() => (value ? String(value).trim() : ""), [value]);

  const [uri, setUri] = useState(null);
  const [loading, setLoading] = useState(false);

  // vi resolver kun hvis det ligner en storage path/key
  const shouldResolve = useMemo(() => looksLikeStoragePath(raw), [raw]);

  useEffect(() => {
    let alive = true;

    const run = async () => {
      // tom value -> vis placeholder
      if (!raw) {
        if (alive) {
          setUri(null);
          setLoading(false);
        }
        return;
      }

      // direkte url/file/data -> brug den
      if (!shouldResolve) {
        if (alive) {
          setUri(raw);
          setLoading(false);
        }
        return;
      }

      // ellers -> resolve (Supabase storage key)
      if (alive) setLoading(true);

      try {
        const resolved = await resolveRequestImageUri(raw);
        if (!alive) return;

        // hvis resolver returnerer tom -> placeholder
        setUri(resolved ? String(resolved) : null);
      } catch (err) {
        if (!alive) return;

        // ✅ Drop spam for "Object not found"
        if (!isObjectNotFoundError(err)) {
          console.warn("resolveRequestImageUri failed:", err?.message || err);
        }

        setUri(null);
      } finally {
        if (alive) setLoading(false);
      }
    };

    run();

    return () => {
      alive = false;
    };
  }, [raw, shouldResolve]);

  if (loading) {
    return (
      <View style={[placeholderStyle, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!uri) {
    return (
      <View style={[placeholderStyle, { alignItems: "center", justifyContent: "center", gap: 6 }]}>
        <Ionicons name="image-outline" size={28} color="#B0BEC8" />
        <Text style={{ fontSize: 12, fontWeight: "600", color: "#B0BEC8" }}>Ingen billeder</Text>
      </View>
    );
  }

  return <Image source={{ uri }} style={imageStyle} resizeMode={resizeMode} />;
}
