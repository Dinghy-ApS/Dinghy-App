// /components/mechanics/requests/RequestImage.js
import React, { useEffect, useRef, useState } from "react";
import { View, Text, Image } from "react-native";
import { resolveRequestImageUri } from "../../../services/requestsService";

export default function RequestImage({
  value,
  imageStyle,
  placeholderStyle,
  placeholderText = "HarborHub",
  hideWhenEmpty = false,
}) {
  const [uri, setUri] = useState(null);
  const retryRef = useRef(0);

  useEffect(() => {
    let alive = true;
    retryRef.current = 0;

    (async () => {
      const next = await resolveRequestImageUri(value);
      if (alive) setUri(next);
    })();

    return () => {
      alive = false;
    };
  }, [value]);

  const handleError = async () => {
    if (retryRef.current >= 1) {
      setUri(null);
      return;
    }
    retryRef.current += 1;

    const next = await resolveRequestImageUri(value);
    setUri(next);
  };

  if (!uri) {
    if (hideWhenEmpty) return null;

    return (
      <View style={[placeholderStyle, { alignItems: "center", justifyContent: "center" }]}>
        <Text style={{ fontWeight: "900", opacity: 0.55 }}>{placeholderText}</Text>
      </View>
    );
  }

  return <Image source={{ uri }} style={imageStyle} resizeMode="cover" onError={handleError} />;
}
