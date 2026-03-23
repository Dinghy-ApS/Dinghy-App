// supabase.js
import "react-native-url-polyfill/auto";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { createClient, processLock } from "@supabase/supabase-js";

const extra = Constants.expoConfig?.extra ?? {};
const SUPABASE_URL = extra.EXPO_PUBLIC_SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY =
  extra.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    ...(Platform.OS !== "web" ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    lock: processLock,
  },
});

// ✅ Sørg for Realtime websocket altid har korrekt JWT (ellers filtrerer RLS events væk)
async function syncRealtimeAuth() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token ?? null;
  try {
    supabase.realtime.setAuth(token);
  } catch (e) {
    // hvis supabase-js ændrer API i fremtiden, så failer vi ikke appen
    console.warn("[Supabase] realtime.setAuth failed:", e?.message || e);
  }
}

// on auth changes (also handles initial session sync)
supabase.auth.onAuthStateChange((_event, session) => {
  const token = session?.access_token ?? null;
  try {
    supabase.realtime.setAuth(token);
  } catch {}
});

// RN best practice for token refresh
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

console.log("SUPABASE_URL", SUPABASE_URL);
console.log("ANON_PREFIX", (SUPABASE_ANON_KEY || "").slice(0, 10)); // skal starte med "eyJhbGci"
