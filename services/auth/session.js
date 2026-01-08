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
