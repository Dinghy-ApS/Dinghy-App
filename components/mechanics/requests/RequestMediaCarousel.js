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

// Stable sort: billeder først, videoer sidst (men bevar intern rækkefølge indenfor hver type)
function sortImagesFirst(list) {
  const images = [];
  const videos = [];
  for (const x of list) {
    if (x.type === "video") videos.push(x);
    else images.push(x);
  }
  return [...images, ...videos];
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

  // resolved items: [{ id, uri, type }]
  const [resolved, setResolved] = useState([]);

  // Hold styr på hvilket media-sæt vi sidst har vist, så vi ikke nulstiller unødigt
  const items = useMemo(() => normalizeMediaInput(media), [media]);

  // Signature der kun ændrer sig hvis paths/type ændrer sig (ikke hvis parent re-render/reload laver nye objekter)
  const signature = useMemo(() => {
    return items.map((m) => `${m.type}:${m.path}`).join("|");
  }, [items]);

  // Hjælp til at scroll’e når width først er kendt
  const pendingIndexRef = useRef(null);
  const scrollToIndex = useCallback(
    (idx, animated = false) => {
      if (!scrollRef.current) return;

      if (!width) {
        pendingIndexRef.current = idx;
        return;
      }

      scrollRef.current.scrollTo({ x: idx * width, animated });
    },
    [width]
  );

  const onLayout = useCallback(
    (e) => {
      const w = e?.nativeEvent?.layout?.width;
      if (w && w !== width) {
        setWidth(w);

        // Hvis vi havde en pending scroll (fx sat før width var kendt)
        if (pendingIndexRef.current !== null) {
          const idx = pendingIndexRef.current;
          pendingIndexRef.current = null;
          requestAnimationFrame(() => scrollToIndex(idx, false));
        }
      }
    },
    [width, scrollToIndex]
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

  useEffect(() => {
    let alive = true;

    (async () => {
      if (!items.length) {
        setResolved([]);
        setActive(0);
        return;
      }

      setLoading(true);
      try {
        // Resolve signed urls (stabile id'er = path)
        const next = await Promise.all(
          items.map(async (m) => {
            const uri = await resolveRequestImageUri(m.path);
            return { id: m.path, uri: uri || null, type: m.type };
          })
        );

        if (!alive) return;

        // drop nulls
        const clean = next.filter((x) => !!x.uri);

        // ✅ billeder først
        const sorted = sortImagesFirst(clean);

        setResolved(sorted);

        // ✅ IMPORTANT:
        // Bevar nuværende active index hvis muligt (så den ikke hopper tilbage til video)
        // Hvis det er første gang, eller active er udenfor bounds, så start ved første billede.
        const maxIdx = Math.max(0, sorted.length - 1);

        let nextActive = Math.min(active, maxIdx);

        // Hvis vi står på en video (fx index 0 før sort), så start ved første billede (index 0 efter sort)
        // eller find første billede hvis der mod forventning ligger video først
        const firstImageIdx = sorted.findIndex((x) => x.type === "image");
        const fallbackStart = firstImageIdx >= 0 ? firstImageIdx : 0;

        // Hvis vi reloader samme job og active var 0 før, så vil den ellers lande på 0.
        // Det er ok (nu er 0 et billede pga. sort). Men hvis active er out of bounds, brug fallbackStart.
        if (active > maxIdx) nextActive = fallbackStart;

        setActive(nextActive);

        // Scroll til samme index (eller startindex)
        requestAnimationFrame(() => scrollToIndex(nextActive, false));
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };

    // ✅ KUN hvis signature ændrer sig (ikke bare fordi parent har reloadet samme data)
  }, [signature, scrollToIndex, items, active]);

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
              key={m.id} // ✅ stabil key (path), ikke signed uri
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
                style={[
                  carouselStyles.dot,
                  i === active ? carouselStyles.dotActive : carouselStyles.dotInactive,
                ]}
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
