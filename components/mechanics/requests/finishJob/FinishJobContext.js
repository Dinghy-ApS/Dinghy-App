// components/mechanics/requests/finishJob/FinishJobContext.js
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import DinghyAlert from "../../../../services/DinghyAlert";
import * as ImagePicker from "expo-image-picker";

import { supabase } from "../../../../supabase";
import { friendlyError } from "../../../../utils/errorMessages";
import { compressImage, compressVideo } from "../../../../services/media/compress";
import {
  getJobDetail,
  getServiceCatalogMap,
  normalizeServiceRequest,
  getCurrentUserId,
} from "../../../../services/requestsService";
import {
  finalizeServiceBookEntry,
} from "../../../../services/serviceBookService";
import { fetchServiceCategorySnapshot } from "../../../../services/categories";

const STORAGE_BUCKET = "service-media";

let VideoThumbnailsModule = null;
try {
  // Optional native module: flow skal stadig virke uden thumbnails.
  VideoThumbnailsModule = require("expo-video-thumbnails");
} catch {
  VideoThumbnailsModule = null;
}

export const MEDIA_TYPES = [
  { key: "before", label: "Før" },
  { key: "after", label: "Efter" },
  { key: "receipt", label: "Kvittering" },
  { key: "other", label: "Andet" },
];

function uidSafe() {
  return String(Date.now()) + "_" + Math.random().toString(16).slice(2);
}

function extFromMime(mime, fallback = null) {
  const m = String(mime || "").toLowerCase();
  if (!m) return fallback;
  if (m.includes("image/jpeg")) return "jpg";
  if (m.includes("image/jpg")) return "jpg";
  if (m.includes("image/png")) return "png";
  if (m.includes("image/webp")) return "webp";
  if (m.includes("image/heic")) return "heic";
  if (m.includes("image/heif")) return "heif";
  if (m.includes("video/mp4")) return "mp4";
  if (m.includes("video/quicktime")) return "mov";
  return fallback;
}

function guessExtFromUri(uri, fallback = "jpg") {
  const clean = String(uri || "").split("?")[0];
  const dot = clean.lastIndexOf(".");
  if (dot === -1) return fallback;
  const ext = clean.slice(dot + 1).toLowerCase();
  if (!ext) return fallback;
  if (ext === "jpeg") return "jpg";
  return ext;
}

function extFromFileName(fileName) {
  const f = String(fileName || "").trim();
  if (!f) return null;
  const dot = f.lastIndexOf(".");
  if (dot === -1) return null;
  const ext = f.slice(dot + 1).toLowerCase();
  if (!ext) return null;
  if (ext === "jpeg") return "jpg";
  return ext;
}

function contentTypeFromExt(ext, fallback = "application/octet-stream") {
  const e = String(ext || "").toLowerCase();
  if (e === "jpg" || e === "jpeg") return "image/jpeg";
  if (e === "png") return "image/png";
  if (e === "webp") return "image/webp";
  if (e === "heic") return "image/heic";
  if (e === "heif") return "image/heif";
  if (e === "mp4") return "video/mp4";
  if (e === "mov") return "video/quicktime";
  return fallback;
}

async function uriToArrayBuffer(uri) {
  const res = await fetch(uri);
  if (!res.ok) throw new Error("Kunne ikke læse fil");
  return await res.arrayBuffer();
}

function upsertEngineHoursLine(note, hoursText) {
  const line = `Motortimer: ${hoursText}`;
  const n = String(note || "");
  const re = /^motortimer\s*:\s*.*$/gim;

  if (re.test(n)) return n.replace(re, line).trim();
  if (!n.trim()) return line;
  return `${line}\n${n}`.trim();
}

// thumbnail cache
const _thumbCache = new Map();
const _thumbInflight = new Map();
async function getVideoThumbAsync(videoUri, { timeMs = 0 } = {}) {
  if (!videoUri) return null;
  if (!VideoThumbnailsModule?.getThumbnailAsync) return null;

  const key = `${videoUri}::${timeMs}`;
  if (_thumbCache.has(key)) return _thumbCache.get(key);
  if (_thumbInflight.has(key)) return _thumbInflight.get(key);

  const p = (async () => {
    try {
      const { uri } = await VideoThumbnailsModule.getThumbnailAsync(videoUri, { time: timeMs });
      if (uri) _thumbCache.set(key, uri);
      return uri || null;
    } catch {
      return null;
    } finally {
      _thumbInflight.delete(key);
    }
  })();

  _thumbInflight.set(key, p);
  return p;
}

const Ctx = createContext(null);

export function FinishJobProvider({ jobId, children }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [uid, setUid] = useState(null);
  const [catalogMap, setCatalogMap] = useState({});
  const [jobRaw, setJobRaw] = useState(null);
  const [serviceComponentOptions, setServiceComponentOptions] = useState([]);

  const [notes, setNotes] = useState("");
  const [engineHours, setEngineHours] = useState(null); // vi gemmer stadig separat, men UX er "i noten"
  const [serviceComponents, setServiceComponents] = useState([]);
  const [nextDueDate, setNextDueDate] = useState("");
  const [nextDueHours, setNextDueHours] = useState("");
  const [recommendationNotes, setRecommendationNotes] = useState("");

  const [materials, setMaterials] = useState([]);
  const [media, setMedia] = useState([]); // { id, localUri, thumbUri?, type, media_kind, mime_type, caption, sort_order, fileName?, fileSize?, duration? }

  const load = useCallback(async () => {
    if (!jobId) {
      setLoading(false);
      setJobRaw(null);
      return;
    }

    setLoading(true);
    try {
      const [id, map, sr, categorySnapshot] = await Promise.all([
        getCurrentUserId(),
        getServiceCatalogMap(),
        getJobDetail(jobId),
        fetchServiceCategorySnapshot(),
      ]);
      setUid(id || null);
      setCatalogMap(map || {});
      setJobRaw(sr || null);
      setServiceComponentOptions(
        (categorySnapshot?.leafOptions || []).map((option) => ({
          key: option.key,
          label: option.label,
          root: option.root,
          id: option.id,
          name: option.name,
        }))
      );
    } catch (e) {
      console.error("FinishJob load error:", e);
      DinghyAlert.show("Fejl", friendlyError(e, "Kunne ikke hente opgaven — prøv igen."), { type: "danger" });
      setJobRaw(null);
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    load();
  }, [load]);

  const job = useMemo(() => normalizeServiceRequest(jobRaw, catalogMap), [jobRaw, catalogMap]);

  const title = useMemo(() => job?.service_name || job?.title || "Service", [job]);
  const boatName = useMemo(() => {
    const b = jobRaw?.boat ?? jobRaw?.boats ?? null;
    const boat = Array.isArray(b) ? b[0] : b;
    return boat?.name ? String(boat.name) : "";
  }, [jobRaw]);

  // ---- Completion rules (så CTA først bliver aktiv når ALT er udfyldt) ----
  const notesDone = useMemo(() => Boolean(String(notes || "").trim()), [notes]);

  const normalizedMaterials = useMemo(() => {
    return (materials || [])
      .map((m) => ({
        brand: String(m.brand || "").trim() || null,
        product_name: String(m.product_name || "").trim(),
        spec: String(m.spec || "").trim() || null,
        color_hex: String(m.color_hex || "").trim() || null,
        qty: String(m.qty || "").trim()
          ? Number(String(m.qty).replace(",", "."))
          : null,
        unit: String(m.unit || "").trim() || null,
        part_number: String(m.part_number || "").trim() || null,
      }))
      .filter((m) => Boolean(m.product_name));
  }, [materials]);

  const materialsDone = useMemo(() => normalizedMaterials.length > 0, [normalizedMaterials]);
  const mediaDone = useMemo(() => (media || []).length > 0, [media]);
  const servicePlanDone = useMemo(
    () =>
      serviceComponents.length > 0 ||
      Boolean(String(nextDueDate || "").trim()) ||
      Boolean(String(nextDueHours || "").trim()) ||
      Boolean(String(recommendationNotes || "").trim()),
    [serviceComponents, nextDueDate, nextDueHours, recommendationNotes]
  );

  const allDone = useMemo(() => notesDone && materialsDone && mediaDone, [notesDone, materialsDone, mediaDone]);

  const selectedServiceComponents = useMemo(() => {
    const wanted = new Set((serviceComponents || []).map((value) => String(value || "").trim()).filter(Boolean));
    return serviceComponentOptions.filter((option) => wanted.has(option.key));
  }, [serviceComponentOptions, serviceComponents]);

  const toggleServiceComponent = useCallback((key) => {
    const nextKey = String(key || "").trim();
    if (!nextKey) return;

    setServiceComponents((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      return list.includes(nextKey) ? list.filter((item) => item !== nextKey) : [...list, nextKey];
    });
  }, []);

  // ---- Notes helpers ----
  const setEngineHoursFromText = useCallback(
    (txt) => {
      const raw = String(txt || "").trim();
      if (!raw) {
        setEngineHours(null);
        return;
      }
      const n = Number(raw.replace(",", "."));
      if (!Number.isFinite(n) || n < 0) {
        DinghyAlert.show("Ugyldig motortime", "Skriv fx 512.5", { type: "danger" });
        return;
      }
      setEngineHours(n);
      setNotes((prev) => upsertEngineHoursLine(prev, raw));
    },
    [setNotes]
  );

  // ---- Materials ----
  const addMaterial = useCallback(() => {
    setMaterials((prev) => [
      ...prev,
      {
        id: uidSafe(),
        brand: "",
        product_name: "",
        spec: "",
        color_hex: "",
        qty: "",
        unit: "",
        part_number: "",
      },
    ]);
  }, []);

  const updateMaterial = useCallback((id, key, value) => {
    setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, [key]: value } : m)));
  }, []);

  const removeMaterial = useCallback((id) => {
    setMaterials((prev) => prev.filter((m) => m.id !== id));
  }, []);

  // ---- Media ----
  const ensureMediaPermissions = useCallback(async () => {
    const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!lib.granted) {
      DinghyAlert.show("Adgang kræves", "Giv adgang til billeder/videoer for at tilføje dokumentation.", { type: "warning" });
      return false;
    }
    return true;
  }, []);

  const pickMedia = useCallback(
    async (typeKey) => {
      const ok = await ensureMediaPermissions();
      if (!ok) return;

      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        allowsMultipleSelection: true,
        selectionLimit: 0,
        quality: 0.9,
        videoMaxDuration: 45,
      });

      if (res.canceled) return;

      const assets = res.assets || [];

      setMedia((prev) => {
        const start = prev.length;
        const next = assets.map((a, idx) => {
          const mediaKind = a.type === "video" ? "video" : "image";
          return {
            id: uidSafe(),
            localUri: a.uri,
            thumbUri: null,
            type: typeKey,
            media_kind: mediaKind,
            mime_type: a.mimeType || null,
            fileName: a.fileName || null,
            fileSize: typeof a.fileSize === "number" ? a.fileSize : null,
            duration: typeof a.duration === "number" ? a.duration : null,
            caption: "",
            sort_order: start + idx,
          };
        });
        return [...prev, ...next];
      });

      // thumbnails (async)
      setTimeout(() => {
        assets.forEach(async (a) => {
          if (a.type !== "video") return;
          const thumb = await getVideoThumbAsync(a.uri, { timeMs: 0 });
          if (!thumb) return;
          setMedia((prev) =>
            prev.map((x) => (x.localUri === a.uri && x.media_kind === "video" ? { ...x, thumbUri: thumb } : x))
          );
        });
      }, 0);
    },
    [ensureMediaPermissions]
  );

  const removeMedia = useCallback((id) => {
    setMedia((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const cycleMediaType = useCallback((id) => {
    setMedia((prev) =>
      prev.map((x) => {
        if (x.id !== id) return x;
        const idx = MEDIA_TYPES.findIndex((t) => t.key === x.type);
        const next = MEDIA_TYPES[(idx + 1) % MEDIA_TYPES.length]?.key || "other";
        return { ...x, type: next };
      })
    );
  }, []);

  const setMediaCaption = useCallback((id, caption) => {
    setMedia((prev) => prev.map((x) => (x.id === id ? { ...x, caption } : x)));
  }, []);

  const acceptedAmountMinor = useMemo(() => {
    const price = Number(
      job?.accepted_price ??
        job?.acceptedPrice ??
        jobRaw?.accepted_price ??
        jobRaw?.acceptedPrice ??
        jobRaw?.budget ??
        job?.budget ??
        NaN
    );

    if (!Number.isFinite(price) || price <= 0) return null;
    return Math.round(price * 100);
  }, [job, jobRaw]);

  // ---- Upload + submit ----
  const uploadAllMedia = useCallback(async ({ jobId, mediaItems }) => {
    const out = [];

    for (const item of mediaItems) {
      if (item?.fileSize && item.fileSize > 49 * 1024 * 1024) {
        throw new Error("En fil er for stor (max ~50MB).");
      }

      const ext =
        extFromFileName(item.fileName) ||
        extFromMime(item.mime_type, null) ||
        guessExtFromUri(item.localUri, item.media_kind === "video" ? "mp4" : "jpg");

      const fileName = `${uidSafe()}.${ext}`;
      const storagePath = `service_requests/${jobId}/${fileName}`;

      // Compress before upload
      const uploadUri =
        item.media_kind === "video"
          ? await compressVideo(item.localUri)
          : await compressImage(item.localUri);

      const arrayBuffer = await uriToArrayBuffer(uploadUri);
      const contentType = item.mime_type || contentTypeFromExt(ext);

      const { error: upErr } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, arrayBuffer, {
        contentType,
        upsert: false,
        cacheControl: "3600",
      });

      if (upErr) {
        console.error("upload error:", upErr);
        throw new Error("Upload fejlede. Prøv igen.");
      }

      out.push({
        type: item.type || "other",
        media_kind: item.media_kind || "image",     // ✅ vigtigt
        mime_type: contentType || null,             // ✅ vigtigt
        storage_path: storagePath,
        caption: item.caption || null,
        sort_order: Number.isFinite(item.sort_order) ? item.sort_order : 0,
      });
    }

    return out;
  }, []);

  const submit = useCallback(async () => {
    if (!jobId) throw new Error("Mangler jobId");
    if (!uid) throw new Error("Ikke logget ind – log ind igen og prøv.");

    const boatId = jobRaw?.boat_id ?? jobRaw?.boat?.id ?? (Array.isArray(jobRaw?.boats) ? jobRaw.boats[0]?.id : jobRaw?.boats?.id) ?? null;
    if (!boatId) throw new Error("Opgaven har ingen båd tilknyttet. Kontakt support.");

    if (!allDone) {
      throw new Error("Udfyld note, tilføj materialer og tilføj dokumentation før du kan afslutte.");
    }

    setSaving(true);
    try {
      const uploadedMedia = await uploadAllMedia({
        jobId,
        mediaItems: (media || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
      });

      const finish = {
        notes: String(notes || "").trim() || null,
        engine_hours: Number.isFinite(engineHours) ? engineHours : null,
        materials: normalizedMaterials,
        media: uploadedMedia,
      };

      const { data, error } = await supabase.rpc("finish_service_request", {
        p_job_id: jobId,
        p_provider_id: uid,
        p_finish: finish,
      });

      if (error) {
        console.error("finish rpc error:", error);
        throw new Error(friendlyError(error, "Kunne ikke afslutte jobbet — prøv igen eller kontakt support."));
      }

      // Sæt betalings- og dokumentations-kolonner.
      const now = new Date().toISOString();
      await supabase
        .from("service_requests")
        .update({
          marked_complete_at: now,
          marked_complete_by: uid,
          flow_step: "awaiting_payment",
          documentation_locked: true,
        })
        .eq("id", jobId);

      // Best-effort notifikation til owner: opgaven er færdig, betal nu.
      try {
        const { data: notifyData, error: notifyErr } = await supabase.functions.invoke(
          "notify-owner-job-completed",
          {
            body: { job_id: jobId },
          }
        );

        if (notifyErr) {
          console.warn(
            "[FinishJob] notify-owner-job-completed fejl:",
            notifyErr.message || notifyErr,
            {
              jobId,
              uid,
              notifyData,
            }
          );
        } else {
          console.log("[FinishJob] notify-owner-job-completed ok:", notifyData);
        }
      } catch (e) {
        console.warn("[FinishJob] notify-owner-job-completed exception:", e?.message || e, {
          jobId,
          uid,
        });
      }

      const entryId =
        typeof data === "string"
          ? data
          : typeof data?.entry_id === "string"
          ? data.entry_id
          : typeof data?.id === "string"
          ? data.id
          : null;

      const nextDueHoursNumber = Number(String(nextDueHours || "").replace(",", "."));
      const nextDueHoursValue =
        Number.isFinite(nextDueHoursNumber) && nextDueHoursNumber > 0 ? Math.round(nextDueHoursNumber) : null;

      const finalizeResult = await finalizeServiceBookEntry({
        entry_id: entryId,
        job_id: jobId,
        components: selectedServiceComponents,
        next_due_date: String(nextDueDate || "").trim() || null,
        next_due_hours: nextDueHoursValue,
        recommendation_notes: String(recommendationNotes || "").trim() || null,
        work_notes: finish.notes,
        engine_hours: finish.engine_hours,
        materials: normalizedMaterials,
        media: uploadedMedia,
        amount_minor: acceptedAmountMinor,
      });

      return {
        entryId,
        serviceBookFinalizeOk: finalizeResult?.ok !== false,
      };
    } finally {
      setSaving(false);
    }
  }, [
    acceptedAmountMinor,
    allDone,
    engineHours,
    jobId,
    media,
    nextDueDate,
    nextDueHours,
    normalizedMaterials,
    notes,
    recommendationNotes,
    selectedServiceComponents,
    uid,
    uploadAllMedia,
  ]);

  const value = useMemo(
    () => ({
      // meta
      loading,
      saving,
      jobRaw,
      job,
      title,
      boatName,

      // state
      notes,
      setNotes,
      engineHours,
      setEngineHoursFromText,
      serviceComponents,
      serviceComponentOptions,
      selectedServiceComponents,
      toggleServiceComponent,
      nextDueDate,
      setNextDueDate,
      nextDueHours,
      setNextDueHours,
      recommendationNotes,
      setRecommendationNotes,

      materials,
      addMaterial,
      updateMaterial,
      removeMaterial,
      normalizedMaterials,

      media,
      pickMedia,
      removeMedia,
      cycleMediaType,
      setMediaCaption,

      // completion
      notesDone,
      materialsDone,
      mediaDone,
      servicePlanDone,
      allDone,

      // submit
      submit,
    }),
    [
      loading,
      saving,
      jobRaw,
      job,
      title,
      boatName,
      notes,
      engineHours,
      setEngineHoursFromText,
      serviceComponents,
      serviceComponentOptions,
      selectedServiceComponents,
      toggleServiceComponent,
      nextDueDate,
      nextDueHours,
      recommendationNotes,
      materials,
      addMaterial,
      updateMaterial,
      removeMaterial,
      normalizedMaterials,
      media,
      pickMedia,
      removeMedia,
      cycleMediaType,
      setMediaCaption,
      notesDone,
      materialsDone,
      mediaDone,
      servicePlanDone,
      allDone,
      submit,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFinishJob() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFinishJob must be used within FinishJobProvider");
  return v;
}
