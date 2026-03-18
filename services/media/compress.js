// services/media/compress.js
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";

// Lazy-load react-native-compressor — native module kræver rebuild.
// Returnerer null hvis modulet ikke er linket endnu.
function getVideoCompressor() {
  try {
    return require("react-native-compressor").Video;
  } catch {
    return null;
  }
}

const VIDEO_EXTENSIONS = ["mp4", "mov", "avi", "m4v", "mkv", "webm"];

function isVideoUri(uri = "") {
  const clean = String(uri).toLowerCase().split("?")[0].split("#")[0];
  const ext = clean.split(".").pop() || "";
  return VIDEO_EXTENSIONS.includes(ext);
}

/**
 * Compresses an image before upload.
 *
 * - Resizes to max `maxWidth` pixels wide (maintains aspect ratio)
 * - Applies JPEG quality compression
 * - Videos are returned unchanged (no-op)
 * - Falls back to original URI on any error
 *
 * @param {string} localUri   file:// URI from ImagePicker
 * @param {{ maxWidth?: number, quality?: number }} options
 * @returns {Promise<string>} compressed file URI (or original on failure)
 */
export async function compressImage(localUri, { maxWidth = 1920, quality = 0.82 } = {}) {
  if (!localUri || typeof localUri !== "string") return localUri;
  if (isVideoUri(localUri)) return localUri;

  try {
    const result = await manipulateAsync(
      localUri,
      [{ resize: { width: maxWidth } }],
      { compress: quality, format: SaveFormat.JPEG }
    );
    return result.uri;
  } catch (e) {
    console.warn("[compressImage] failed, using original:", e?.message || e);
    return localUri;
  }
}

/**
 * Smaller variant for avatars — 400px max and slightly higher quality.
 */
export async function compressAvatar(localUri) {
  return compressImage(localUri, { maxWidth: 400, quality: 0.88 });
}

/**
 * Compresses a video before upload.
 *
 * - Targets 1280px max resolution (720p)
 * - Reduces bitrate significantly
 * - Typically reduces a 200MB video to 15-30MB
 * - Falls back to original URI on any error
 *
 * @param {string} localUri   file:// URI from ImagePicker
 * @param {(progress: number) => void} [onProgress]  0-1 progress callback
 * @returns {Promise<string>} compressed file URI (or original on failure)
 */
export async function compressVideo(localUri, onProgress) {
  if (!localUri || typeof localUri !== "string") return localUri;

  const VideoCompressor = getVideoCompressor();
  if (!VideoCompressor) {
    console.warn("[compressVideo] react-native-compressor ikke linket — bruger original");
    return localUri;
  }

  try {
    const result = await VideoCompressor.compress(
      localUri,
      {
        compressionMethod: "auto",
        maxSize: 1280,
        minimumFileSizeForCompress: 5, // skip if already < 5MB
      },
      onProgress
    );
    return result;
  } catch (e) {
    console.warn("[compressVideo] failed, using original:", e?.message || e);
    return localUri;
  }
}
