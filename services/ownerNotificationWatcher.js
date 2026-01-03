// /services/ownerNotificationWatcher.js
import {
    collection,
    onSnapshot,
    orderBy,
    query,
    where,
  } from "firebase/firestore";
  import * as Notifications from "expo-notifications";
  import { db } from "../firebase";
  
  // Map status -> overskrift i notifikationen
  const STATUS_TO_TITLE = {
    accepted: "Dit job er accepteret",
    assigned: "Dit job er accepteret",
    in_progress: "Dit job er startet",
    completed: "Dit job er afsluttet",
    paid: "Betaling registreret",
  };
  
  /**
   * Lytter på ejerens opgaver i service_requests og sender lokal notifikation,
   * når status ændrer sig (efter baseline). Åbner JobDetail på tap.
   *
   * Forventet struktur:
   *   service_requests/{jobId} med fields: { owner_id, status, title?/service_type?, updated_at? }
   */
  export function watchOwnerJobsStatus(ownerUid) {
    if (!ownerUid) return () => {};
  
    const primed = { value: false };
    const known = new Map(); // jobId -> status
  
    const qRef = query(
      collection(db, "service_requests"),
      where("owner_id", "==", ownerUid),
      orderBy("updated_at", "desc")
    );
  
    const unsub = onSnapshot(
      qRef,
      async (snap) => {
        const toNotify = [];
  
        snap.forEach((d) => {
          const id = d.id;
          const data = d.data() || {};
          const status = String(data.status || "").toLowerCase();
          const prev = known.get(id);
  
          if (prev == null) {
            // Første gang vi ser doc'et
            known.set(id, status);
          } else if (primed.value && prev !== status) {
            // Status-hop efter baseline
            if (STATUS_TO_TITLE[status]) {
              toNotify.push({ id, data, status });
            }
            known.set(id, status);
          } else {
            // Ingen relevant ændring – opdater cache
            known.set(id, status);
          }
        });
  
        // Første snapshot = baseline (ingen notifikationer)
        if (!primed.value) {
          primed.value = true;
          return;
        }
  
        // Send notifikationer
        for (const n of toNotify) {
          const jobTitle =
            n.data?.service_type ||
            n.data?.title ||
            `Opgave #${String(n.id).slice(0, 6)}`;
  
          try {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: STATUS_TO_TITLE[n.status] || "Opgave opdateret",
                body: jobTitle,
                data: { screen: "JobDetail", jobId: n.id },
              },
              trigger: null,
            });
          } catch (e) {
            console.log("Owner status notif fejl:", e?.message || e);
          }
        }
      },
      (err) => console.log("watchOwnerJobsStatus fejl:", err?.message || err)
    );
  
    return () => unsub?.();
  }