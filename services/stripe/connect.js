// services/stripe/connect.js
import { supabase } from "../../supabase";

function normalizeFnError(error) {
  if (!error) return null;
  return error?.message || error?.name || String(error);
}

export async function connectCreateAccount() {
  const { data, error } = await supabase.functions.invoke("connect-create-account", {
    body: {},
  });

  if (error) throw new Error(normalizeFnError(error));
  return data || {};
}

export async function connectGetAccountLink({ return_url, refresh_url }) {
  const { data, error } = await supabase.functions.invoke("connect-account-link", {
    body: { return_url, refresh_url },
  });

  if (error) throw new Error(normalizeFnError(error));
  return data || {};
}

export async function connectGetAccountStatus() {
  const { data, error } = await supabase.functions.invoke("connect-account-status", {
    body: {},
  });

  if (error) throw new Error(normalizeFnError(error));
  return data || {};
}
