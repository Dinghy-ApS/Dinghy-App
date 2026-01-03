// /services/chatNotificationWatcher.js
import {
    collection,
    collectionGroup,
    onSnapshot,
    orderBy,
    query,
    where,
    limit,
  } from "firebase/firestore";
  import * as Notifications from "expo-notifications";
  import { db } from "../firebase";
  
  /**
   * Noter om skema:
   *  A) Samtale-struktur (mest almindelig):
   *     chats/{conversationId}/messages/{messageId}
   *     message fields: { toId, fromId, text, createdAt: Timestamp, read: boolean, fromName? }
   *     chats/{conversationId} fields: { participants: [uid1, uid2, ...] }
   *
   *  B) Hvis din struktur afviger, ret bare feltnavne nedenfor (toId/read/createdAt/participants).
   */
  
  function safeText(s, n = 80) {
    return (s || "").toString().replace(/\s+/g, " ").slice(0, n);
  }
  
  /**
   * Primær strategi (A): collectionGroup("messages")
   * - Lytter kun på seneste ulæste besked til brugeren.
   */
  function startCollectionGroupWatcher(uid) {
    const state = { primed: false, lastDocKey: null };
  
    console.log("[chatWatcher] startCollectionGroupWatcher");
    const qRef = query(
      collectionGroup(db, "messages"),
      where("toId", "==", uid),
      where("read", "==", false),
      orderBy("createdAt", "desc"),
      limit(1)
    );
  
    const unsub = onSnapshot(
      qRef,
      async (snap) => {
        const d = snap.docs[0];
  
        if (!d) {
          if (!state.primed) {
            console.log("[chatWatcher] primed (no docs yet)");
            state.primed = true;
          }
          return;
        }
  
        const data = d.data() || {};
        const docKey = `${d.ref.path}@${data?.createdAt?.seconds || "0"}`;
        const conversationId = d.ref.parent?.parent?.id;
  
        if (!state.primed) {
          state.primed = true;
          state.lastDocKey = docKey;
          console.log("[chatWatcher] baseline doc:", d.ref.path);
          return;
        }
  
        if (docKey === state.lastDocKey) return;
        state.lastDocKey = docKey;
  
        const sender = data.fromName || "Ny besked";
        const text = safeText(data.text);
  
        console.log("[chatWatcher] NEW message → notify:", d.ref.path, text);
  
        try {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: "Ny besked",
              body: `${sender}: ${text}`,
              data: { screen: "Chat", conversationId },
            },
            trigger: null,
          });
        } catch (e) {
          console.log("[chatWatcher] schedule error:", e?.message || e);
        }
      },
      (err) => {
        console.log("[chatWatcher] collectionGroup error:", err?.message || err);
      }
    );
  
    return unsub;
  }
  
  /**
   * Fallback strategi (B): pr. samtale
   * - Finder alle chats hvor brugeren deltager (participants array-contains uid)
   * - Lytter på ulæste beskeder i hver chat (toId==uid AND read==false)
   * Justér "participants" felt-navnet hvis det hedder noget andet hos jer.
   */
  function startPerConversationWatcher(uid) {
    console.log("[chatWatcher] startPerConversationWatcher");
    const convoUnsubs = new Map(); // conversationId -> unsub
    const state = { primedConvos: new Set(), lastDocKey: new Map() };
  
    // 1) Lyt på liste af samtaler hvor brugeren deltager
    const convosQ = query(
      collection(db, "chats"),
      where("participants", "array-contains", uid)
    );
  
    const unsubConvos = onSnapshot(
      convosQ,
      (snap) => {
        const seen = new Set();
  
        snap.forEach((c) => {
          const conversationId = c.id;
          seen.add(conversationId);
          if (convoUnsubs.has(conversationId)) return;
  
          // 2) For hver samtale: lyt kun på seneste ulæste besked til brugeren
          const msgsQ = query(
            collection(db, "chats", conversationId, "messages"),
            where("toId", "==", uid),
            where("read", "==", false),
            orderBy("createdAt", "desc"),
            limit(1)
          );
  
          const unsubOne = onSnapshot(
            msgsQ,
            async (msnap) => {
              const d = msnap.docs[0];
              if (!d) {
                state.primedConvos.add(conversationId);
                return;
              }
  
              const data = d.data() || {};
              const docKey = `${d.ref.path}@${data?.createdAt?.seconds || "0"}`;
              const lastKey = state.lastDocKey.get(conversationId);
  
              if (!state.primedConvos.has(conversationId)) {
                state.primedConvos.add(conversationId);
                state.lastDocKey.set(conversationId, docKey);
                console.log("[chatWatcher] baseline in convo:", d.ref.path);
                return;
              }
  
              if (docKey === lastKey) return;
              state.lastDocKey.set(conversationId, docKey);
  
              const sender = data.fromName || "Ny besked";
              const text = safeText(data.text);
  
              console.log("[chatWatcher] NEW message in convo → notify:", d.ref.path, text);
  
              try {
                await Notifications.scheduleNotificationAsync({
                  content: {
                    title: "Ny besked",
                    body: `${sender}: ${text}`,
                    data: { screen: "Chat", conversationId },
                  },
                  trigger: null,
                });
              } catch (e) {
                console.log("[chatWatcher] schedule error:", e?.message || e);
              }
            },
            (err) => console.log("[chatWatcher] convo messages error:", err?.message || err)
          );
  
          convoUnsubs.set(conversationId, unsubOne);
        });
  
        // Ryd op for samtaler, der ikke længere findes
        for (const [cid, u] of convoUnsubs.entries()) {
          if (!seen.has(cid)) {
            u?.();
            convoUnsubs.delete(cid);
            state.primedConvos.delete(cid);
            state.lastDocKey.delete(cid);
          }
        }
      },
      (err) => {
        console.log("[chatWatcher] convos error:", err?.message || err);
      }
    );
  
    // samlet stop
    return () => {
      unsubConvos?.();
      for (const u of convoUnsubs.values()) u?.();
      convoUnsubs.clear();
    };
  }
  
  /**
   * Offentlig API:
   *  - Vi prøver først collectionGroup (A).
   *  - Hvis det fejler (mangler index eller anderledes skema), kan du
   *    tvinge fallback ved at kalde watchIncomingMessages(uid, { mode: "per-conversation" }).
   */
  export function watchIncomingMessages(uid, opts = {}) {
    if (!uid) return () => {};
    const mode = opts.mode || "collection-group"; // "collection-group" | "per-conversation"
  
    if (mode === "per-conversation") {
      return startPerConversationWatcher(uid);
    }
  
    try {
      // Start collectionGroup watcher
      const stopA = startCollectionGroupWatcher(uid);
      // Valgfrit: start OGSÅ per-conversation parallelt, hvis du vil være 110% sikker:
      // const stopB = startPerConversationWatcher(uid);
      return () => {
        stopA?.();
        // stopB?.();
      };
    } catch (e) {
      console.log("[chatWatcher] falling back to per-conversation:", e?.message || e);
      return startPerConversationWatcher(uid);
    }
  }