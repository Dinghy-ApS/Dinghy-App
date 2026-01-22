// components/shared/requests/RequestImage.js
import React, { useEffect, useMemo, useState } from "react";
import { View, Text, Image, ActivityIndicator } from "react-native";
import { resolveRequestImageUri } from "../../../services/requestsService";

function isWebUrl(v) {
  const s = String(v || "");
  return s.startsWith("http://") || s.startsWith("https://");
}

export default function RequestImage({
  value,
  imageStyle,
  placeholderStyle,
  placeholderText = "HarborHub",
  resizeMode = "cover",
}) {
  const raw = value ? String(value) : "";
  const [uri, setUri] = useState(null);
  const [loading, setLoading] = useState(false);

  const shouldResolve = useMemo(() => !!raw && !isWebUrl(raw), [raw]);

  useEffect(() => {
    let alive = true;

    (async () => {
      if (!raw) {
        setUri(null);
        return;
      }

      if (!shouldResolve) {
        setUri(raw);
        return;
      }

      setLoading(true);
      try {
        const resolved = await resolveRequestImageUri(raw);
        if (!alive) return;
        setUri(resolved || null);
      } catch {
        if (alive) setUri(null);
      } finally {
        if (alive) setLoading(false);
      }
    })();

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
        <Text style={{ fontWeight: "900", opacity: 0.55 }}>{placeholderText}</Text>
      </View>
    );
  }

  return <Image source={{ uri }} style={imageStyle} resizeMode={resizeMode} />;
}
