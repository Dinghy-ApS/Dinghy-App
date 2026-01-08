import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { View, Text, Image, ScrollView, ActivityIndicator, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { resolveRequestImageUri } from "../../../services/requestsService";

import carouselStyles from "../../../styles/mechanics/requests/requestMediaCarouselStyles";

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
      const type =
        item.type === "video"
          ? "video"
          : item.type === "image"
          ? "image"
          : inferTypeFromPath(path);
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
  onPressMedia, // ({ index, item, resolved }) => void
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
            const uri = await resolveRequestImageUri(m.path); // signed url (image + video)
            return { uri: uri || null, type: m.type };
          })
        );

        if (!alive) return;

        const clean = next.filter((x) => !!x.uri);
        setResolved(clean);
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

  const onLayout = useCallback(
    (e) => {
      const w = e?.nativeEvent?.layout?.width;
      if (w && w !== width) setWidth(w);
    },
    [width]
  );

  const onMomentumEnd = useCallback(
    (e) => {
      const x = e?.nativeEvent?.contentOffset?.x || 0;
      const w = width || 1;
      const idx = Math.round(x / w);
      setActive(idx);
    },
    [width]
  );

  if (loading) {
    return (
      <View style={[placeholderStyle, carouselStyles.center]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!resolved.length) {
    if (hideWhenEmpty) return null;
    return (
      <View style={[placeholderStyle, carouselStyles.center]}>
        <Text style={carouselStyles.placeholderText}>{placeholderText}</Text>
      </View>
    );
  }

  return (
    <View style={carouselStyles.wrap} onLayout={onLayout}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        scrollEventThrottle={16}
        contentContainerStyle={carouselStyles.scrollContent}
      >
        {resolved.map((m, idx) => {
          const w = width || "100%";

          return (
            <Pressable
              key={`${m.uri}_${idx}`}
              style={[carouselStyles.slide, { width: w }]}
              onPress={() => onPressMedia?.({ index: idx, item: m, resolved })}
            >
              {m.type === "video" ? (
                <View style={[carouselStyles.videoPreview, imageStyle]}>
                  <View style={carouselStyles.playBadge}>
                    <Ionicons name="play" size={18} color="rgba(255,255,255,0.95)" />
                  </View>
                  <Ionicons name="play-circle" size={56} color="rgba(255,255,255,0.95)" />
                  <Text style={carouselStyles.videoText}>Afspil video</Text>
                  <Text style={carouselStyles.videoSubText}>Tryk for fullscreen</Text>
                </View>
              ) : (
                <>
                  <Image source={{ uri: m.uri }} style={imageStyle} resizeMode="cover" />
                  <View style={carouselStyles.zoomBadge}>
                    <Ionicons name="search" size={14} color="rgba(0,0,0,0.75)" />
                    <Text style={carouselStyles.zoomText}>Zoom</Text>
                  </View>
                </>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {resolved.length > 1 && (
        <>
          <View style={carouselStyles.dotsWrap}>
            {resolved.map((_, i) => (
              <View
                key={`dot_${i}`}
                style={[carouselStyles.dot, i === active ? carouselStyles.dotActive : carouselStyles.dotInactive]}
              />
            ))}
          </View>

          <View style={carouselStyles.counterWrap}>
            <Text style={carouselStyles.counterText}>
              {Math.min(active + 1, resolved.length)}/{resolved.length}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}
