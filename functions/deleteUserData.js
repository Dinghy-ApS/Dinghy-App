// functions/deleteUserData.js
const { onRequest } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const { logger } = require("firebase-functions");
const { admin, db, bucket } = require("./admin");
const { FieldPath } = require("firebase-admin/firestore");

// Alt i EU (matcher din klient)
setGlobalOptions({ region: "europe-west1" });

function allowCORS(req, res) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).send("");
    return true;
  }
  return false;
}

function jsonError(res, status, message, extra = {}) {
  return res.status(status).json({
    ok: false,
    error: message,
    ...extra,
  });
}

function pickBearerToken(req) {
  const authHeader = req.headers.authorization || "";
  const m = authHeader.match(/^Bearer\s+(.+)$/i);
  return m ? m[1] : null;
}

function isMissingIndexError(e) {
  const msg = String(e?.message || e || "").toLowerCase();
  return msg.includes("requires an index") || msg.includes("create it here");
}

async function deleteQueryBatch(query, batchSize = 300) {
  let total = 0;

  // Sikrer stabil paging: orderBy doc id
  let q = query.orderBy(FieldPath.documentId());

  while (true) {
    const snap = await q.limit(batchSize).get();
    if (snap.empty) break;

    const batch = db.batch();
    for (const d of snap.docs) batch.delete(d.ref);
    await batch.commit();

    total += snap.size;

    if (snap.size < batchSize) break;

    const last = snap.docs[snap.docs.length - 1];
    q = query.orderBy(FieldPath.documentId()).startAfter(last.id);
  }

  return total;
}

async function deleteStoragePrefix(prefix) {
  try {
    await bucket.deleteFiles({ prefix });
    return { ok: true };
  } catch (e) {
    const msg = e?.message || String(e);
    logger.warn(`Storage delete failed for prefix "${prefix}": ${msg}`);
    return { ok: false, error: msg };
  }
}

async function unionJobIdsForOwner(uid) {
  const ids = new Set();

  const q1 = db.collection("service_requests").where("ownerId", "==", uid);
  const q2 = db.collection("service_requests").where("owner_id", "==", uid);

  const [s1, s2] = await Promise.allSettled([q1.get(), q2.get()]);

  if (s1.status === "fulfilled") s1.value.docs.forEach((d) => ids.add(d.id));
  if (s2.status === "fulfilled") s2.value.docs.forEach((d) => ids.add(d.id));

  return Array.from(ids);
}

exports.deleteUserData = onRequest(async (req, res) => {
  try {
    if (allowCORS(req, res)) return;

    if (req.method !== "POST") {
      return jsonError(res, 405, "Kun POST er tilladt.");
    }

    // ---- Verificér ID-token ----
    const token = pickBearerToken(req);
    if (!token) {
      return jsonError(res, 401, "Login kræves (mangler ID token).");
    }

    let decoded;
    try {
      decoded = await admin.auth().verifyIdToken(token);
    } catch (e) {
      logger.warn("verifyIdToken failed:", e?.message || e);
      return jsonError(res, 401, "Ugyldigt ID token.");
    }

    const uid = decoded.uid;

    const progress = {
      uid,
      deleted: {
        jobs: 0,
        bidsByUser: 0,
        bidsUnderUserJobs: 0,
        assignedJobs: 0,
      },
      storage: {
        profiles: null,
        userUploads: null,
        jobImages: [],
      },
      warnings: [],
      steps: [],
    };

    const step = (name, data = {}) => {
      progress.steps.push({ name, ...data });
    };

    // 1) Hent job-ids (ownerId + owner_id)
    let jobIds = [];
    try {
      jobIds = await unionJobIdsForOwner(uid);
      step("fetchJobs", { count: jobIds.length });
    } catch (e) {
      const msg = e?.message || String(e);
      logger.error("fetch jobs failed:", msg);
      return jsonError(res, 500, `Fetch jobs failed: ${msg}`, { progress });
    }

    // 2) Slet bids oprettet af brugeren (collectionGroup) — BEST EFFORT
    try {
      const qA = db.collectionGroup("bids").where("mechanicId", "==", uid);
      const qB = db.collectionGroup("bids").where("mechanic_id", "==", uid);

      const [a, b] = await Promise.allSettled([deleteQueryBatch(qA), deleteQueryBatch(qB)]);

      const nA = a.status === "fulfilled" ? a.value : 0;
      const nB = b.status === "fulfilled" ? b.value : 0;

      progress.deleted.bidsByUser = nA + nB;
      step("deleteBidsByUser", { deleted: progress.deleted.bidsByUser });

      // Hvis index mangler: returnér en pæn fejl (ellers blot warning)
      const firstRej = a.status === "rejected" ? a.reason : (b.status === "rejected" ? b.reason : null);
      if (firstRej && isMissingIndexError(firstRej)) {
        return jsonError(
          res,
          500,
          "Firestore-indeks mangler til collection group 'bids'. Opret det foreslåede indeks i Firestore → Indexes.",
          { progress }
        );
      }

      if (a.status === "rejected") {
        logger.error("delete bids mechanicId failed:", a.reason);
        progress.warnings.push(`Kunne ikke slette bids (mechanicId): ${String(a.reason?.message || a.reason)}`);
      }
      if (b.status === "rejected") {
        logger.error("delete bids mechanic_id failed:", b.reason);
        progress.warnings.push(`Kunne ikke slette bids (mechanic_id): ${String(b.reason?.message || b.reason)}`);
      }
    } catch (e) {
      const msg = e?.message || String(e);
      logger.error("Step 2 failed:", msg);

      if (isMissingIndexError(e)) {
        return jsonError(
          res,
          500,
          "Firestore-indeks mangler til collection group 'bids'. Opret det foreslåede indeks i Firestore → Indexes.",
          { progress }
        );
      }

      progress.warnings.push(`Step 2 fejl (ignored): ${msg}`);
    }

    // 3) Slet bids under brugerens egne jobs — BEST EFFORT
    try {
      let n = 0;
      for (const jobId of jobIds) {
        const bidsSub = db.collection("service_requests").doc(jobId).collection("bids");
        n += await deleteQueryBatch(bidsSub);
      }
      progress.deleted.bidsUnderUserJobs = n;
      step("deleteBidsUnderMyJobs", { deleted: n });
    } catch (e) {
      const msg = e?.message || String(e);
      logger.error("delete bids under my jobs failed:", msg);
      progress.warnings.push(`Kunne ikke slette bud under egne jobs: ${msg}`);
    }

    // 4) Slet jobs ejet af brugeren (ownerId + owner_id) — BEST EFFORT
    try {
      const q1 = db.collection("service_requests").where("ownerId", "==", uid);
      const q2 = db.collection("service_requests").where("owner_id", "==", uid);

      const [n1, n2] = await Promise.allSettled([deleteQueryBatch(q1), deleteQueryBatch(q2)]);

      const d1 = n1.status === "fulfilled" ? n1.value : 0;
      const d2 = n2.status === "fulfilled" ? n2.value : 0;

      progress.deleted.jobs = d1 + d2;
      step("deleteJobs", { deleted: progress.deleted.jobs });

      if (n1.status === "rejected") progress.warnings.push(`Delete jobs(ownerId) warning: ${String(n1.reason?.message || n1.reason)}`);
      if (n2.status === "rejected") progress.warnings.push(`Delete jobs(owner_id) warning: ${String(n2.reason?.message || n2.reason)}`);
    } catch (e) {
      const msg = e?.message || String(e);
      logger.error("delete jobs failed:", msg);
      progress.warnings.push(`Kunne ikke slette jobs: ${msg}`);
    }

    // 5) Slet assigned_jobs (provider) — BEST EFFORT
    try {
      const assignedRef = db.collection("providers").doc(uid).collection("assigned_jobs");
      progress.deleted.assignedJobs = await deleteQueryBatch(assignedRef);
      step("deleteAssignedJobs", { deleted: progress.deleted.assignedJobs });
    } catch (e) {
      const msg = e?.message || String(e);
      logger.error("delete assigned_jobs failed:", msg);
      progress.warnings.push(`Kunne ikke slette assigned_jobs: ${msg}`);
    }

    // 6) Slet profil-docs (owners/providers/users) — BEST EFFORT
    try {
      await Promise.allSettled([
        db.collection("owners").doc(uid).delete(),
        db.collection("providers").doc(uid).delete(),
        db.collection("users").doc(uid).delete(),
      ]);
      step("deleteProfileDocs", { ok: true });
    } catch (e) {
      const msg = e?.message || String(e);
      logger.warn("delete profile docs warning:", msg);
      progress.warnings.push(`Kunne ikke slette profil-docs: ${msg}`);
    }

    // 7) Storage cleanup — BEST EFFORT (billing/storage kan fejle)
    try {
      progress.storage.profiles = await deleteStoragePrefix(`profiles/${uid}/`);
      progress.storage.userUploads = await deleteStoragePrefix(`userUploads/${uid}/`);

      for (const jobId of jobIds) {
        const r = await deleteStoragePrefix(`jobImages/${jobId}/`);
        progress.storage.jobImages.push({ jobId, ...r });
      }

      step("storageCleanup", { ok: true });
    } catch (e) {
      const msg = e?.message || String(e);
      logger.warn("storage cleanup failed (ignored):", msg);
      progress.warnings.push(`Storage cleanup fejlede (ignored): ${msg}`);
    }

    return res.json({ ok: true, progress });
  } catch (err) {
    const msg = err?.message || String(err);
    logger.error("deleteUserData UNHANDLED ERROR:", msg);
    return jsonError(res, 500, msg);
  }
});
