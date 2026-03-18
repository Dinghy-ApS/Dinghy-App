import { supabase } from "../../supabase";
import { compressImage } from "../media/compress";

const BOATS_BUCKET = "boats";

const _cache = new Map(); // key -> { uri, expMs }
const _inflight = new Map(); // key -> Promise<string|null>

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

function isObjectNotFoundError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("object not found") || msg.includes("not found") || msg.includes("404");
}

function normalizeStoragePath(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  if (isRemoteUrl(value) || isLocalFileUrl(value) || isDataUrl(value)) return value;
  if (value.startsWith(`${BOATS_BUCKET}/`)) return value.slice(`${BOATS_BUCKET}/`.length);
  return value;
}

function extFromUri(uri = "") {
  const clean = String(uri).split("?")[0].split("#")[0];
  const m = clean.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = (m?.[1] || "jpg").toLowerCase();

  if (ext === "jpeg") return "jpg";
  if (!["jpg", "png", "webp", "heic"].includes(ext)) return "jpg";
  return ext;
}

function contentTypeFromExt(ext) {
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "heic") return "image/heic";
  return "image/jpeg";
}

function makeBoatImagePath({ ownerId, ext }) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${ownerId}/${Date.now()}_${rand}.${ext}`;
}

async function uriToArrayBuffer(uri) {
  const res = await fetch(uri);
  if (!res.ok) throw new Error("Kunne ikke læse billedfilen.");
  return await res.arrayBuffer();
}

export async function uploadBoatImage({ ownerId, localUri }) {
  if (!ownerId) throw new Error("Mangler ownerId.");
  if (!localUri) throw new Error("Mangler billede.");

  // Resize to max 1920px + quality 0.82 before upload
  const compressedUri = await compressImage(localUri);

  const ext = extFromUri(compressedUri);
  const contentType = contentTypeFromExt(ext);
  const image_path = makeBoatImagePath({ ownerId, ext });
  const arrayBuffer = await uriToArrayBuffer(compressedUri);

  const { error } = await supabase.storage.from(BOATS_BUCKET).upload(image_path, arrayBuffer, {
    upsert: false,
    contentType,
    cacheControl: "3600",
  });

  if (error) throw new Error(error.message || "Kunne ikke uploade bådbilledet.");

  return { image_path };
}

export async function removeBoatImage(imagePath) {
  const normalized = normalizeStoragePath(imagePath);
  if (!normalized) return true;
  if (isRemoteUrl(normalized) || isLocalFileUrl(normalized) || isDataUrl(normalized)) return true;

  const { error } = await supabase.storage.from(BOATS_BUCKET).remove([normalized]);
  if (error && !isObjectNotFoundError(error)) {
    throw new Error(error.message || "Kunne ikke slette bådbillede.");
  }

  _cache.delete(normalized);
  _inflight.delete(normalized);

  return true;
}

export async function resolveBoatImageUri(value, { force = false, ttlSeconds = 60 * 60 } = {}) {
  const normalized = normalizeStoragePath(value);
  if (!normalized) return null;
  if (isRemoteUrl(normalized) || isLocalFileUrl(normalized) || isDataUrl(normalized)) return normalized;

  if (!force) {
    const cached = _cache.get(normalized);
    if (cached?.uri && cached?.expMs && Date.now() < cached.expMs) return cached.uri;
    if (_inflight.has(normalized)) return _inflight.get(normalized);
  }

  const p = (async () => {
    try {
      // Request a resized version (max 800px wide, 75% quality) from Supabase's CDN transform
      const transform = { width: 800, quality: 75 };

      const { data: signedData, error: signedErr } = await supabase.storage
        .from(BOATS_BUCKET)
        .createSignedUrl(normalized, ttlSeconds, { transform });

      if (!signedErr && signedData?.signedUrl) {
        const bufferMs = 30 * 1000;
        _cache.set(normalized, {
          uri: signedData.signedUrl,
          expMs: Date.now() + ttlSeconds * 1000 - bufferMs,
        });
        return signedData.signedUrl;
      }

      const { data } = supabase.storage.from(BOATS_BUCKET).getPublicUrl(normalized, { transform });
      const pub = data?.publicUrl || null;

      if (pub) {
        _cache.set(normalized, {
          uri: pub,
          expMs: Date.now() + 24 * 60 * 60 * 1000,
        });
      } else if (!isObjectNotFoundError(signedErr)) {
        console.warn("resolveBoatImageUri failed:", signedErr?.message || signedErr);
      }

      return pub;
    } finally {
      _inflight.delete(normalized);
    }
  })();

  _inflight.set(normalized, p);
  return p;
}
