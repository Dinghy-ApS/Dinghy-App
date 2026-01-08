import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { View, Text, Image, ScrollView, ActivityIndicator, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Video, ResizeMode } from "expo-av";
import { resolveRequestImageUri } from "../../../services/requestsService";

function inferTypeFromPath(p) {
  const clean = String(p || "").split("?")[0];
  const ext = (clean.split(".").pop() || "").toLowerCase();
  if (["mp4", "mov", "m4v", "webm"].includes(ext)) return "video";
  return "image";
}

function normalizeMediaInput(media) {
  const arr = Array.isArray(media) ? media : [];
  const out = [];

  for (const item of arr) {
    if (!item) continue;

    if (typeof item === "string") {
      out.push({ path: item, type: inferTypeFromPath(item) });
      continue;
    }

    if (typeof item === "object") {
      const path = item.path || item.uri || item.url || item.signedUrl || null;
      if (!path) continue;
      const type = item.type === "video" ? "video" : item.type === "image" ? "image" : inferTypeFromPath(path);
      out.push({ path, type });
    }
  }

  // dedupe på path
  const seen = new Set();
  return out.filter((x) => {
    const k = String(x.path);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export default function RequestMediaCarousel({
  media,
  imageStyle,
  placeholderStyle,
  placeholderText = "HarborHub",
  hideWhenEmpty = false,
}) {
  const scrollRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resolved, setResolved] = useState([]); // [{ uri, type }]

  const items = useMemo(() => normalizeMediaInput(media), [media]);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!items.length) {
        setResolved([]);
        return;
      }
      setLoading(true);
      try {
        const next = await Promise.all(
          items.map(async (m) => {
            const uri = await resolveRequestImageUri(m.path); // virker også til video (signed url)
            return { uri: uri || null, type: m.type };
          })
        );
        if (!alive) return;
        setResolved(next.filter((x) => !!x.uri));
        setActive(0);
        requestAnimationFrame(() => {
          scrollRef.current?.scrollTo({ x: 0, animated: false });
        });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [items]);

  const onLayout = useCallback((e) => {
    const w = e?.nativeEvent?.layout?.width;
    if (w && w !== width) setWidth(w);
  }, [width]);

  const onMomentumEnd = useCallback((e) => {
    const x = e?.nativeEvent?.contentOffset?.x || 0;
    const w = width || 1;
    const idx = Math.round(x / w);
    setActive(idx);
  }, [width]);

  if (loading) {
    return (
      <View style={[placeholderStyle, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!resolved.length) {
    if (hideWhenEmpty) return null;
    return (
      <View style={[placeholderStyle, { alignItems: "center", justifyContent: "center" }]}>
        <Text style={{ fontWeight: "900", opacity: 0.55 }}>{placeholderText}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }} onLayout={onLayout}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        scrollEventThrottle={16}
        contentContainerStyle={{ height: "100%" }}
      >
        {resolved.map((m, idx) => {
          const isActive = idx === active;
          const w = width || "100%";

          return (
            <View key={`${m.uri}_${idx}`} style={{ width: w, height: "100%" }}>
              {m.type === "video" ? (
                isActive ? (
                  <Video
                    source={{ uri: m.uri }}
                    style={imageStyle}
                    resizeMode={ResizeMode.COVER}
                    useNativeControls
                    shouldPlay={false}
                    isLooping
                  />
                ) : (
                  <View
                    style={[
                      imageStyle,
                      {
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: "rgba(0,0,0,0.35)",
                      },
                    ]}
                  >
                    <Ionicons name="play-circle" size={52} color="rgba(255,255,255,0.95)" />
                    <Text style={{ marginTop: 8, color: "rgba(255,255,255,0.95)", fontWeight: "900" }}>
                      Video
                    </Text>
                  </View>
                )
              ) : (
                <Image source={{ uri: m.uri }} style={imageStyle} resizeMode="cover" />
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Dots + counter */}
      {resolved.length > 1 && (
        <>
          <View
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 14,
              flexDirection: "row",
              justifyContent: "center",
              gap: 6,
            }}
          >
            {resolved.map((_, i) => (
              <View
                key={`dot_${i}`}
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 7,
                  backgroundColor: i === active ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.45)",
                }}
              />
            ))}
          </View>

          <View
            style={{
              position: "absolute",
              right: 14,
              bottom: 14,
              backgroundColor: "rgba(255,255,255,0.92)",
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: Platform.OS === "ios" ? 6 : 5,
              borderWidth: 1,
              borderColor: "rgba(0,0,0,0.06)",
            }}
          >
            <Text style={{ fontWeight: "900", fontSize: 12 }}>
              {Math.min(active + 1, resolved.length)}/{resolved.length}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}
