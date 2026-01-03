// /services/bidNotificationWatcher.js
import { db } from "../firebase";
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  limit,
} from "firebase/firestore";
import * as Notifications from "expo-notifications";

/* DKK helper (bruges i begge watchere) */
const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";

/* =========================================================
 * 1) BUD-WATCHER (DIN EKSISTERENDE)
 *    Lytter på seneste bud for hver jobId og sender NOTIF,
 *    når der kommer et nyt bud efter baseline.
 * =======================================================*/
export function watchBidsForJobs(jobIds) {
  if (!Array.isArray(jobIds) || jobIds.length === 0) {
    return () => {};
  }

  const unsubs = [];
  const lastSeenMap = new Map(); // jobId -> lastSeenTimestamp (ms)
  const primed = new Set(); // jobIds der har fået første snapshot

  jobIds.forEach((jobId) => {
    try {
      const bidsRef = collection(db, `service_requests/${jobId}/bids`);
      const q = query(bidsRef, orderBy("created_at", "desc"), limit(1));

      const unsub = onSnapshot(
        q,
        async (snap) => {
          const doc = snap.docs[0];
          if (!doc) {
            lastSeenMap.set(jobId, 0);
            primed.add(jobId);
            return;
          }

          const data = doc.data() || {};
          const createdAt =
            (data.created_at?.toMillis && data.created_at.toMillis()) ||
            (data.created_at?.seconds
              ? data.created_at.seconds * 1000
              : undefined) ||
            Date.now();

          const prev = lastSeenMap.get(jobId) || 0;

          // Første gang: baseline, ingen notifikation
          if (!primed.has(jobId)) {
            lastSeenMap.set(jobId, createdAt);
            primed.add(jobId);
            return;
          }

          // Nyt bud efter baseline -> notifikation
          if (createdAt > prev) {
            lastSeenMap.set(jobId, createdAt);

            const provider =
              data.provider_name || data.provider || "Mekaniker";
            const price = DKK(data.price);

            try {
              await Notifications.scheduleNotificationAsync({
                content: {
                  title: "Nyt bud på din opgave",
                  body: `${provider} har budt ${price}`,
                  data: { screen: "RequestBids", jobId },
                },
                trigger: null,
              });
            } catch (e) {
              console.log(
                "Kunne ikke schedule lokal notifikation:",
                e?.message || e
              );
            }
          }
        },
        (err) => {
          console.log("Bid watcher fejl for job", jobId, err?.message || err);
        }
      );

      unsubs.push(unsub);
    } catch (e) {
      console.log(
        "Kunne ikke starte bid-watcher for",
        jobId,
        e?.message || e
      );
    }
  });

  return () => {
    unsubs.forEach((u) => u?.());
  };
}

/* =========================================================
 * 2) ACCEPTED-WATCHER (NY)
 *    Lytter på providers/{uid}/assigned_jobs og sender NOTIF,
 *    når der kommer et nyt doc (assigned) eller status hopper
 *    til accepted/assigned/in_progress efter baseline.
 * =======================================================*/
export function watchAcceptedJobsForProvider(uid) {
  if (!uid) return () => {};

  const primed = { value: false };
  const known = new Map(); // jobId -> { status }

  const qRef = query(
    collection(db, "providers", uid, "assigned_jobs"),
    orderBy("assigned_at", "desc")
  );

  const unsub = onSnapshot(
    qRef,
    async (snap) => {
      const newDocs = [];
      const changedToAccepted = [];

      snap.forEach((d) => {
        const jobId = d.id;
        const data = d.data() || {};
        const prev = known.get(jobId);
        const status = String(data.status || "").toLowerCase();
        const isAccepted =
          status === "accepted" || status === "assigned" || status === "in_progress";

        if (!prev) {
          known.set(jobId, { status });
          if (primed.value) newDocs.push({ jobId, data });
        } else {
          if (primed.value) {
            const prevAcc =
              String(prev.status || "").toLowerCase() === "accepted" ||
              String(prev.status || "").toLowerCase() === "assigned" ||
              String(prev.status || "").toLowerCase() === "in_progress";
            if (!prevAcc && isAccepted) {
              changedToAccepted.push({ jobId, data });
            }
          }
          known.set(jobId, { status });
        }
      });

      // Første snapshot er baseline
      if (!primed.value) {
        primed.value = true;
        return;
      }

      const fire = async ({ jobId, data }) => {
        const title =
          data.title ||
          data.service_type ||
          data.name ||
          `Opgave #${String(jobId).slice(0, 6)}`;
        const price =
          Number.isFinite(Number(data.price)) ? DKK(Number(data.price)) : null;

        try {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: "Dit bud blev accepteret",
              body: price ? `${title} · ${price}` : `${title}`,
              data: { screen: "JobDetail", jobId },
            },
            trigger: null,
          });
        } catch (e) {
          console.log(
            "Kunne ikke schedule lokal notifikation:",
            e?.message || e
          );
        }
      };

      for (const n of newDocs) await fire(n);
      for (const c of changedToAccepted) await fire(c);
    },
    (err) => {
      console.log("Provider accepted watcher fejl:", err?.message || err);
    }
  );

  return () => unsub?.();
}