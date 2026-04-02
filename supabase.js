// supabase.js
import "react-native-url-polyfill/auto";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { runtimeEnv } from "./config/runtimeEnv";

const SUPABASE_URL = runtimeEnv.supabaseUrl;
const SUPABASE_ANON_KEY = runtimeEnv.supabaseAnonKey;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    ...(Platform.OS !== "web" ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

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
