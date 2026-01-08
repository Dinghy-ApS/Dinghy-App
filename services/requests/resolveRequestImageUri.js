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
const _warned = new Set();

function normalizeStoragePath(raw) {
  const v = String(raw || "").trim();
  if (!v) return null;

  // allerede en URL
  if (v.startsWith("http://") || v.startsWith("https://")) return v;

  // lokal preview (kamera/galleri)
  if (v.startsWith("file://")) return v;

  // nogle gemmer "requests/<owner>/<request>/<file>"
  if (v.startsWith(`${BUCKET}/`)) return v.slice(`${BUCKET}/`.length);

  // hvis nogen gemmer "storage/v1/object/public/requests/..."
  // så bare returnér det som URL hvis det faktisk er URL.
  // (ellers falder vi igennem)
  if (v.includes("/storage/v1/object/")) return v;

  // ellers antag: det er en storage path
  return v;
}

export async function resolveRequestImageUri(value, { force = false, ttlSeconds = 3600 } = {}) {
  const normalized = normalizeStoragePath(value);
  if (!normalized) return null;

  // hvis normalizeStoragePath returnerede en URL eller file://, så brug den direkte
  if (normalized.startsWith("http://") || normalized.startsWith("https://") || normalized.startsWith("file://")) {
    return normalized;
  }

  // cache-hit
  if (!force) {
    const cached = _cache.get(normalized);
    if (cached?.uri && cached.expMs && Date.now() < cached.expMs) return cached.uri;
  }

  // dedupe samtidige kald
  if (!force && _inflight.has(normalized)) return _inflight.get(normalized);

  const p = (async () => {
    try {
      if (REQUESTS_BUCKET_IS_PUBLIC) {
        const { data } = supabase.storage.from(BUCKET).getPublicUrl(normalized);
        const url = data?.publicUrl || null;
        if (url) {
          _cache.set(normalized, { uri: url, expMs: Date.now() + 24 * 60 * 60 * 1000 }); // “lang” cache
        }
        return url;
      }

      // private bucket => signed url
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(normalized, ttlSeconds);
      if (error) {
        if (!_warned.has(normalized)) {
          _warned.add(normalized);
          console.warn("resolveRequestImageUri failed:", error?.message || error);
          console.warn("Path was:", normalized);
        }
        return null;
      }

      const url = data?.signedUrl || null;
      if (url) {
        // cache lidt kortere end ttl, så vi ikke rammer udløb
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
