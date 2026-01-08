// services/auth/session.js
import { supabase } from "../../supabase";
import { throwIfError } from "./helpers";

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  throwIfError(error);
  return data?.session ?? null;
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  throwIfError(error);
  return data?.user ?? null;
}

export async function getUserId() {
  const session = await getSession();
  return session?.user?.id ?? null;
}

export function onAuthStateChange(callback) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback?.(event, session);
  });
  return data.subscription;
}

/**
 * Bruges når brugeren klikker på verification-linket i emailen,
 * og appen åbnes via deep link (fx harborhub://auth/callback?...).
 *
 * Supabase exchange'r auth code i URL til en rigtig session.
 */
export async function exchangeCodeForSession(url) {
  if (!url) throw new Error("URL mangler.");

  const { data, error } = await supabase.auth.exchangeCodeForSession(url);
  throwIfError(error);
  return data;
}

/**
 * Valgfri helper: vent kort på at session bliver sat efter exchange.
 * Brugbar hvis du oplever race conditions i UI/navigation.
 */
export async function waitForSession({ timeoutMs = 6000, intervalMs = 200 } = {}) {
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    const session = await getSession();
    if (session) return session;
    // lille sleep
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  return null;
}