import { supabase } from "../supabase";

const FUNCTIONS_BASE = `${supabase.supabaseUrl}/functions/v1`;
const CREATE_PI_URL = `${FUNCTIONS_BASE}/create-payment-intent`;

async function getJwt() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error("Du er ikke logget ind (mangler access token).");
  return String(token).trim();
}

export async function createPaymentIntentForServiceRequest({ service_request_id }) {
  const jwt = await getJwt();

  const res = await fetch(CREATE_PI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabase.supabaseKey,          // ✅ fra klienten
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify({ service_request_id }),
  });

  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}

  if (!res.ok) throw new Error(json?.error || json?.message || text || `Serverfejl (${res.status})`);
  if (!json?.clientSecret) throw new Error("Serveren returnerede ikke clientSecret.");

  return json;
}
