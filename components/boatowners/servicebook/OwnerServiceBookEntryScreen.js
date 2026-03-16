// /components/boatowners/servicebook/OwnerServiceBookEntryScreen.js
import React, { useCallback, useMemo, useRef, useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  Image,
  Pressable,
  ActivityIndicator,
  Alert,
  Modal,
  StatusBar,
  Share,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRoute, useFocusEffect } from "@react-navigation/native";
import { VideoView, useVideoPlayer } from "expo-video";
import * as VideoThumbnails from "expo-video-thumbnails";

import { supabase } from "../../../supabase";
import {
  getServiceBookEntryById,
  getServiceBookComponents,
  getServiceBookSourceMeta,
  getServiceBookRecommendation,
} from "../../../services/servicebook";
import styles, { colors } from "../../../styles/boatowners/servicebook/serviceBookStyles";

const MEDIA_BUCKET = "service-media";
const MEDIA_BUCKET_IS_PUBLIC = false;

/** ---------- Utils ---------- */

const DKK = (minor) => {
  const v = Number(minor);
  if (!Number.isFinite(v)) return "—";
  return new Intl.NumberFormat("da-DK", {
    style: "currency",
    currency: "DKK",
    maximumFractionDigits: 0,
  }).format(v / 100);
};

function fmtDate(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("da-DK", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(d);
}

function fmtDateOnly(ts) {
  if (!ts) return "";
  const d = new Date(`${ts}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("da-DK", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(d);
}

function toHexOrFallback(v) {
  const s = String(v || "").trim().toLowerCase();
  if (!s) return "#CBD5E1";
  if (s.startsWith("#")) return s;

  const map = {
    gul: "#FACC15",
    rød: "#EF4444",
    rod: "#EF4444",
    blå: "#3B82F6",
    blaa: "#3B82F6",
    grøn: "#22C55E",
    gron: "#22C55E",
    sort: "#111827",
    hvid: "#F8FAFC",
    grå: "#94A3B8",
    graa: "#94A3B8",
    grålig: "#94A3B8",
  };
  return map[s] || "#CBD5E1";
}

/** ---------- Media URL resolver (PUBLIC eller SIGNED) ---------- */

const _cache = new Map(); // path -> { uri, expMs }
const _inflight = new Map(); // path -> Promise
const _warned = new Set();

function normalizeStoragePath(raw) {
  const v = String(raw || "").trim();
  if (!v) return null;

  if (v.startsWith("http://") || v.startsWith("https://")) return v;
  if (v.startsWith("file://")) return v;

  // hvis nogen gemmer "service-media/<path>"
  if (v.startsWith(`${MEDIA_BUCKET}/`)) return v.slice(`${MEDIA_BUCKET}/`.length);

  return v;
}

async function resolveServiceMediaUri(rawPath, { force = false, ttlSeconds = 3600 } = {}) {
  const normalized = normalizeStoragePath(rawPath);
  if (!normalized) return null;

  if (normalized.startsWith("http://") || normalized.startsWith("https://") || normalized.startsWith("file://")) {
    return normalized;
  }

  if (!force) {
    const cached = _cache.get(normalized);
    if (cached?.uri && cached?.expMs && Date.now() < cached.expMs) return cached.uri;
    if (_inflight.has(normalized)) return _inflight.get(normalized);
  }

  const p = (async () => {
    try {
      if (MEDIA_BUCKET_IS_PUBLIC) {
        const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(normalized);
        const url = data?.publicUrl || null;
        if (url) _cache.set(normalized, { uri: url, expMs: Date.now() + 24 * 60 * 60 * 1000 });
        return url;
      }

      const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(normalized, ttlSeconds);

      if (error) {
        if (!_warned.has(normalized)) {
          _warned.add(normalized);
          console.warn("resolveServiceMediaUri failed:", error?.message || error);
          console.warn("Path was:", normalized);
        }
        return null;
      }

      const url = data?.signedUrl || null;
      if (url) {
        const bufferMs = 30 * 1000;
        _cache.set(normalized, { uri: url, expMs: Date.now() + ttlSeconds * 1000 - bufferMs });
      }
      return url;
    } finally {
      _inflight.delete(normalized);
    }
  })();

  _inflight.set(normalized, p);
  return p;
}

/** ---------- Media helpers ---------- */

const VIDEO_EXTS = [".mp4", ".mov", ".m4v", ".webm"];
function isVideoItem(m) {
  const mime = String(m?.mime_type || "").toLowerCase();
  if (mime.startsWith("video/")) return true;

  const p = String(m?.storage_path || "").toLowerCase();
  return VIDEO_EXTS.some((ext) => p.endsWith(ext));
}

// thumbnail cache
const _thumbCache = new Map(); // key -> thumbUri
const _thumbInflight = new Map(); // key -> Promise

async function getVideoThumbAsync(videoUri, { timeMs = 0 } = {}) {
  if (!videoUri) return null;
  const key = `${videoUri}::${timeMs}`;

  if (_thumbCache.has(key)) return _thumbCache.get(key);
  if (_thumbInflight.has(key)) return _thumbInflight.get(key);

  const p = (async () => {
    try {
      const { uri } = await VideoThumbnails.getThumbnailAsync(videoUri, { time: timeMs });
      if (uri) _thumbCache.set(key, uri);
      return uri || null;
    } catch (e) {
      console.warn("Video thumbnail failed:", e?.message || e);
      return null;
    } finally {
      _thumbInflight.delete(key);
    }
  })();

  _thumbInflight.set(key, p);
  return p;
}

/** ---------- Media tile ---------- */

function MediaTile({ item, style, onOpen }) {
  const [uri, setUri] = useState(null);
  const [thumbUri, setThumbUri] = useState(null);
  const retryRef = useRef(0);

  const isVideo = useMemo(() => isVideoItem(item), [item]);

  useEffect(() => {
    let alive = true;
    retryRef.current = 0;
    setUri(null);
    setThumbUri(null);

    (async () => {
      const u = await resolveServiceMediaUri(item?.storage_path);
      if (!alive) return;
      setUri(u);

      if (isVideo && u) {
        const t = await getVideoThumbAsync(u, { timeMs: 0 });
        if (alive) setThumbUri(t);
      }
    })();

    return () => {
      alive = false;
    };
  }, [item?.storage_path, isVideo]);

  const handleImageError = async () => {
    if (retryRef.current >= 1) return;
    retryRef.current += 1;

    const u = await resolveServiceMediaUri(item?.storage_path, { force: true });
    setUri(u);

    if (isVideo && u) {
      const t = await getVideoThumbAsync(u, { timeMs: 0 });
      setThumbUri(t);
    }
  };

  const displayUri = isVideo ? (thumbUri || null) : uri;

  return (
    <Pressable
      onPress={() => uri && onOpen?.({ kind: isVideo ? "video" : "image", uri })}
      style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}
      disabled={!uri}
    >
      {!displayUri ? (
        <View style={[style, { backgroundColor: "rgba(15,23,42,0.08)", alignItems: "center", justifyContent: "center" }]}>
          {isVideo ? <Ionicons name="videocam" size={22} color="rgba(15,23,42,0.45)" /> : null}
        </View>
      ) : (
        <>
          <Image source={{ uri: displayUri }} style={style} onError={handleImageError} />
          {isVideo && (
            <>
              {/* Play badge */}
              <View
                style={{
                  position: "absolute",
                  left: 8,
                  top: 8,
                  backgroundColor: "rgba(0,0,0,0.45)",
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                <Ionicons name="play" size={14} color="#fff" />
                <Text style={{ color: "#fff", fontWeight: "900", fontSize: 12, marginLeft: 6 }}>Video</Text>
              </View>

              {/* Center play button */}
              <View
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  right: 0,
                  bottom: 0,
                  alignItems: "center",
                  justifyContent: "center",
                }}
                pointerEvents="none"
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 999,
                    backgroundColor: "rgba(0,0,0,0.45)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="play" size={20} color="#fff" />
                </View>
              </View>
            </>
          )}
        </>
      )}
    </Pressable>
  );
}

/** ---------- Media viewer modal ---------- */

function MediaViewer({ visible, onClose, payload }) {
  const kind = payload?.kind;
  const uri = payload?.uri || "";

  // Hook SKAL altid kaldes (ikke conditionally)
  const player = useVideoPlayer(uri, (p) => {
    // init når uri ændrer sig
    p.loop = false;
  });

  // Når modal åbner: start video (kun hvis video)
  useEffect(() => {
    if (!visible) return;
    if (kind !== "video") return;

    try {
      player?.seekTo?.(0);
      player?.play?.();
    } catch {}
  }, [visible, kind, player]);

  // Når modal lukker: stop/pause så den ikke “fanger” UI/touches
  useEffect(() => {
    if (visible) return;
    try {
      player?.pause?.();
      player?.seekTo?.(0);
    } catch {}
  }, [visible, player]);

  if (!visible || !payload?.uri) return null;

  const isVideo = kind === "video";

  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }}>
        {/* Tap outside / overlay closes */}
        <Pressable
          onPress={onClose}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            backgroundColor: "rgba(0,0,0,0.92)",
          }}
        />

        {/* Content sits above overlay */}
        <View style={{ flex: 1 }}>
          {/* Top bar */}
          <View
            style={{
              paddingHorizontal: 14,
              paddingTop: 6,
              paddingBottom: 10,
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "900" }}>
              {isVideo ? "Video" : "Billede"}
            </Text>

            <Pressable
              onPress={onClose}
              style={{
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 999,
                backgroundColor: "rgba(255,255,255,0.12)",
              }}
              hitSlop={10}
            >
              <Ionicons name="close" size={20} color="#fff" />
            </Pressable>
          </View>

          {/* Media */}
          <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 12 }}>
            {isVideo ? (
              <View
                style={{
                  borderRadius: 18,
                  overflow: "hidden",
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.10)",
                }}
              >
                <VideoView
                  player={player}
                  style={{
                    width: "100%",
                    aspectRatio: 9 / 16,
                    maxHeight: "80%",
                    alignSelf: "center",
                    backgroundColor: "#000",
                  }}
                  allowsFullscreen
                  allowsPictureInPicture
                />
              </View>
            ) : (
              <Image
                source={{ uri }}
                style={{ width: "100%", height: "100%" }}
                resizeMode="contain"
              />
            )}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

/** ---------- Screen ---------- */

export default function OwnerServiceBookEntryScreen({ navigation }) {
  const route = useRoute();
  const insets = useSafeAreaInsets();

  const entryId = route?.params?.entryId;

  const [loading, setLoading] = useState(true);
  const [entry, setEntry] = useState(null);

  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerPayload, setViewerPayload] = useState(null);

  const openViewer = useCallback((p) => {
    setViewerPayload(p);
    setViewerOpen(true);
  }, []);

  const closeViewer = useCallback(() => {
    setViewerOpen(false);
    // ryd payload lidt efter for smooth fade
    setTimeout(() => setViewerPayload(null), 150);
  }, []);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!entryId) return;

      if (!silent) setLoading(true);
      try {
        const row = await getServiceBookEntryById(entryId);
        setEntry(row || null);
        navigation?.setOptions?.({ title: "" });
      } catch (e) {
        console.error(e);
        Alert.alert("Fejl", e?.message || "Kunne ikke hente entry.");
        setEntry(null);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [entryId, navigation]
  );

  const firstFocusRef = useRef(true);
  useFocusEffect(
    useCallback(() => {
      const silent = !firstFocusRef.current;
      firstFocusRef.current = false;
      load({ silent });
    }, [load])
  );

  const dt = entry?.entry_date || entry?.created_at;
  const amount = DKK(entry?.amount_minor);
  const isVerified =
    String(entry?.verified_level || "none") !== "none" || !!entry?.verified_at;
  const sourceMeta = getServiceBookSourceMeta(entry);
  const components = getServiceBookComponents(entry);
  const recommendation = getServiceBookRecommendation(entry);

  const mats = Array.isArray(entry?.service_entry_materials) ? entry.service_entry_materials : [];
  const media = Array.isArray(entry?.service_entry_media) ? entry.service_entry_media : [];

  const mediaSorted = useMemo(() => {
    return [...media]
      .filter((m) => !!m?.storage_path)
      .sort((a, b) => (a?.sort_order ?? 0) - (b?.sort_order ?? 0));
  }, [media]);

  const shareEntry = useCallback(async () => {
    const lines = [
      entry?.title || entry?.service_name || "Servicepost",
      fmtDate(dt),
      sourceMeta.label,
      amount !== "—" ? `Beløb: ${amount}` : null,
      recommendation?.nextDueDate ? `Næste service: ${fmtDateOnly(recommendation.nextDueDate)}` : null,
      recommendation?.nextDueHours ? `Næste motortimer: ${recommendation.nextDueHours}` : null,
      components.length ? `Komponenter: ${components.map((component) => component.label).join(", ")}` : null,
      entry?.work_notes ? `Noter: ${entry.work_notes}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await Share.share({
        title: entry?.title || "Servicehistorik",
        message: lines,
      });
    } catch (error) {
      Alert.alert("Kunne ikke dele", error?.message || "Der skete en fejl ved deling.");
    }
  }, [amount, components, dt, entry, recommendation, sourceMeta.label]);

  const bottomPad = 14 + insets.bottom;

  if (loading) {
    return (
      <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
        <View style={{ padding: 24, alignItems: "center" }}>
          <ActivityIndicator />
          <Text style={{ marginTop: 10, color: colors.muted }}>Henter entry…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!entry) {
    return (
      <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Ikke fundet</Text>
          <Text style={styles.emptySub}>Entry findes ikke længere – prøv at gå tilbage.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
      <MediaViewer visible={viewerOpen} onClose={closeViewer} payload={viewerPayload} />

      <ScrollView contentContainerStyle={styles.detailBody} showsVerticalScrollIndicator={false}>
        <Text style={styles.detailTopKicker}>SERVICE LOG</Text>

        <Text style={styles.detailH1}>{entry?.title || entry?.service_name || "Service"}</Text>
        <Text style={styles.detailMeta}>{fmtDate(dt)}</Text>

        {isVerified && sourceMeta.tone === "verified" && (
          <View style={styles.verifiedPill}>
            <Ionicons name="checkmark-circle" size={16} color={colors.successText} />
            <Text style={styles.verifiedText}>HARBORHUB VERIFIED</Text>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>KILDE & TILLID</Text>

          <View style={[styles.card, styles.detailTrustCard]}>
            <View
              style={[
                styles.detailSourcePill,
                sourceMeta.tone === "verified"
                  ? styles.detailSourcePillVerified
                  : sourceMeta.tone === "registered"
                  ? styles.detailSourcePillRegistered
                  : styles.detailSourcePillOwner,
              ]}
            >
              <Text
                style={[
                  styles.detailSourcePillText,
                  sourceMeta.tone === "verified"
                    ? styles.detailSourcePillTextVerified
                    : sourceMeta.tone === "registered"
                    ? styles.detailSourcePillTextRegistered
                    : styles.detailSourcePillTextOwner,
                ]}
              >
                {sourceMeta.label}
              </Text>
            </View>
            <Text style={styles.detailTrustText}>{sourceMeta.sublabel}</Text>
          </View>
        </View>

        {!!components.length && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>KOMPONENTER</Text>

            <View style={[styles.card, styles.detailTrustCard]}>
              <View style={styles.detailComponentsWrap}>
                {components.map((component) => (
                  <View key={component.key} style={styles.detailComponentChip}>
                    <Text style={styles.detailComponentChipText}>{component.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {(recommendation?.nextDueDate || recommendation?.nextDueHours || recommendation?.notes) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>NÆSTE SERVICE</Text>

            <View style={[styles.card, styles.detailTrustCard]}>
              {!!recommendation?.nextDueDate && (
                <Text style={styles.detailTrustText}>Dato: {fmtDateOnly(recommendation.nextDueDate)}</Text>
              )}
              {!!recommendation?.nextDueHours && (
                <Text style={styles.detailTrustText}>Motortimer: {recommendation.nextDueHours}</Text>
              )}
              {!!recommendation?.notes && <Text style={styles.detailTrustText}>{recommendation.notes}</Text>}
            </View>
          </View>
        )}

        {/* Materialer */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>ANVENDTE MATERIALER</Text>

          <View style={[styles.card, { padding: 14 }]}>
            {!mats.length ? (
              <Text style={{ color: colors.muted }}>Ingen materialer registreret.</Text>
            ) : (
              mats.map((m) => (
                <View key={m.id} style={styles.materialRow}>
                  <View style={[styles.swatch, { backgroundColor: toHexOrFallback(m.color_hex) }]} />

                  <View style={styles.materialMid}>
                    <Text style={styles.materialName} numberOfLines={1}>
                      {(m.brand ? `${m.brand} • ` : "") + (m.product_name || "Produkt")}
                    </Text>
                    <Text style={styles.materialSpec} numberOfLines={2}>
                      {[
                        m.spec ? `Spec: ${m.spec}` : null,
                        m.part_number ? `Varenr: ${m.part_number}` : null,
                      ]
                        .filter(Boolean)
                        .join(" • ") || "—"}
                    </Text>
                  </View>

                  <Text style={styles.materialQty}>
                    {m.qty ?? "—"} {m.unit || ""}
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>

        {/* Dokumentation */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>DOKUMENTATION</Text>

          <View style={[styles.card, { padding: 14 }]}>
            {!mediaSorted.length ? (
              <Text style={{ color: colors.muted }}>Ingen billeder/dokumentation endnu.</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mediaRow}>
                {mediaSorted.map((m) => (
                  <MediaTile key={m.id} item={m} style={styles.mediaImg} onOpen={openViewer} />
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Sticky bottom bar */}
      <View style={[styles.bottomBar, { paddingBottom: bottomPad }]}>
        <View style={styles.bottomLeft}>
          <Text style={styles.bottomAmount}>{amount}</Text>
          <Text style={styles.bottomSub} numberOfLines={1}>
            {entry?.engine_hours ? `Motortimer: ${Number(entry.engine_hours).toFixed(1)}` : "Detaljer"}
          </Text>
        </View>

        <Pressable style={styles.ctaBtn} onPress={shareEntry}>
          <Text style={styles.ctaText}>DEL HISTORIK</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
