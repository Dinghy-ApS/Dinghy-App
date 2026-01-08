// services/auth/deleteAccount.js
import { supabase } from "../../supabase";
import { getSession } from "./session";

export async function deleteAccountPermanently() {
  const session = await getSession();
  const token = session?.access_token;
  if (!token) throw new Error("Du er ikke logget ind.");

  const { data, error } = await supabase.functions.invoke("delete-user-data", {
    body: { confirm: true },
    headers: { Authorization: `Bearer ${token}` },
  });

  if (error) throw new Error(error.message || "Sletning fejlede.");

  // ryd lokalt (best-effort)
  try {
    await supabase.auth.signOut();
  } catch {}

  return data;
}
