import React, { useEffect, useMemo, useState } from "react";
import { View, Text, Image, ActivityIndicator } from "react-native";
import { resolveBoatImageUri } from "../../../services/boatsService";

function isRemoteUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("http://") || s.startsWith("https://");
}

function isLocalFileUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("file://") || s.startsWith("content://");
}

function isDataUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("data:image/");
}

function looksLikeStoragePath(v) {
  const s = String(v || "").trim();
  if (!s) return false;
  if (isRemoteUrl(s) || isLocalFileUrl(s) || isDataUrl(s)) return false;
  return true;
}

function isObjectNotFoundError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("object not found") || msg.includes("not found") || msg.includes("404");
}

export default function BoatImage({
  value,
  imageStyle,
  placeholderStyle,
  placeholderText = "Ingen billede",
  resizeMode = "cover",
}) {
  const raw = useMemo(() => (value ? String(value).trim() : ""), [value]);

  const [uri, setUri] = useState(null);
  const [loading, setLoading] = useState(false);

  const shouldResolve = useMemo(() => looksLikeStoragePath(raw), [raw]);

  useEffect(() => {
    let alive = true;

    const run = async () => {
      if (!raw) {
        if (alive) {
          setUri(null);
          setLoading(false);
        }
        return;
      }

      if (!shouldResolve) {
        if (alive) {
          setUri(raw);
          setLoading(false);
        }
        return;
      }

      if (alive) setLoading(true);

      try {
        const resolved = await resolveBoatImageUri(raw);
        if (!alive) return;
        setUri(resolved ? String(resolved) : null);
      } catch (err) {
        if (!alive) return;
        if (!isObjectNotFoundError(err)) {
          console.warn("resolveBoatImageUri failed:", err?.message || err);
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
      <View style={[placeholderStyle, { alignItems: "center", justifyContent: "center" }]}>
        <Text style={{ fontWeight: "800", opacity: 0.55 }}>{placeholderText}</Text>
      </View>
    );
  }

  return <Image source={{ uri }} style={imageStyle} resizeMode={resizeMode} />;
}
