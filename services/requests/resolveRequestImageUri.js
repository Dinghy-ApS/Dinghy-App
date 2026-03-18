// /services/requests/resolveRequestImageUri.js
import { supabase } from "../../supabase";

const BUCKET = "requests";

/**
 * Sæt til true hvis du har gjort bucket public i Supabase Storage.
 * Hvis bucket er private (standard), så brug signed URLs (false).
 */
const REQUESTS_BUCKET_IS_PUBLIC = false;

// Cache så vi ikke laver signed url hele tiden
const _cache = new Map(); // key -> { uri, expMs }
const _inflight = new Map(); // key -> Promise
const _warned = new Set(); // key -> true

function isUrl(v) {
  const s = String(v || "").trim();
  return s.startsWith("http://") || s.startsWith("https://");
}

function isLocal(v) {
  const s = String(v || "").trim();
  return s.startsWith("file://") || s.startsWith("content://");
}

function isObjectNotFoundError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("object not found") || msg.includes("not found") || msg.includes("404");
}

function normalizeStoragePath(raw) {
  const v = String(raw || "").trim();
  if (!v) return null;

  // allerede en URL / lokal fil
  if (isUrl(v) || isLocal(v)) return v;

  // hvis nogen gemmer "requests/<...>" så strip bucket prefix
  if (v.startsWith(`${BUCKET}/`)) return v.slice(`${BUCKET}/`.length);

  // hvis path ligner en Expo iOS bundle ting (skal aldrig resolves)
  if (v.includes("/Bundle/Application/") && v.includes(".app/")) return null;

  // ellers antag: det er en storage key
  return v;
}

export async function resolveRequestImageUri(value, { force = false, ttlSeconds = 3600 } = {}) {
  const normalized = normalizeStoragePath(value);
  if (!normalized) return null;

  // hvis normalize returnerede en URL eller local, brug den direkte
  if (isUrl(normalized) || isLocal(normalized)) return normalized;

  // cache-hit
  if (!force) {
    const cached = _cache.get(normalized);
    if (cached?.uri && cached.expMs && Date.now() < cached.expMs) return cached.uri;
  }

  // dedupe samtidige kald
  if (!force && _inflight.has(normalized)) return _inflight.get(normalized);

  const p = (async () => {
    try {
      // Request a resized version (max 800px wide, 75% quality) from Supabase's CDN transform
      const transform = { width: 800, quality: 75 };

      if (REQUESTS_BUCKET_IS_PUBLIC) {
        const { data } = supabase.storage.from(BUCKET).getPublicUrl(normalized, { transform });
        const url = data?.publicUrl || null;

        if (url) {
          _cache.set(normalized, {
            uri: url,
            expMs: Date.now() + 24 * 60 * 60 * 1000, // lang cache
          });
        }

        return url;
      }

      // private bucket => signed url med transform
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(normalized, ttlSeconds, { transform });

      if (error) {
        // ✅ NO SPAM: Object not found skal ALDRIG logges
        if (!isObjectNotFoundError(error) && !_warned.has(normalized)) {
          _warned.add(normalized);
          console.warn("resolveRequestImageUri failed:", error?.message || error);
          console.warn("Path was:", normalized);
        }
        return null;
      }

      const url = data?.signedUrl || null;

      if (url) {
        const bufferMs = 30 * 1000;
        _cache.set(normalized, {
          uri: url,
          expMs: Date.now() + ttlSeconds * 1000 - bufferMs,
        });
      }

      return url;
    } finally {
      _inflight.delete(normalized);
    }
  })();

  _inflight.set(normalized, p);
  return p;
}
