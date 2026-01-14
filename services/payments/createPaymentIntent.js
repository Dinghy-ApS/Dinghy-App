// services/payments/createPaymentIntent.js
import { supabase } from "../../supabase";

async function getJwt() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error("Du er ikke logget ind (mangler access token).");
  return String(token).trim();
}

export async function createPaymentIntentForServiceRequest({ service_request_id }) {
  if (!service_request_id) throw new Error("service_request_id mangler");

  const jwt = await getJwt();

  const { data, error } = await supabase.functions.invoke("create-payment-intent", {
    body: { service_request_id },
    headers: { Authorization: `Bearer ${jwt}` },
  });

  if (error) {
    // ✅ HER ligger den rigtige fejl (JSON body) – ikke i error.message
    let bodyText = "";
    try {
      bodyText = await error.context?.text?.();
    } catch (_) {}

    console.log("EDGE ERROR MESSAGE:", error.message);
    console.log("EDGE ERROR BODY TEXT:", bodyText);

    let parsed = null;
    try {
      parsed = bodyText ? JSON.parse(bodyText) : null;
    } catch (_) {}

    const msg = parsed?.error || parsed?.message || bodyText || error.message || "Serverfejl";
    throw new Error(msg);
  }

  if (!data?.clientSecret) throw new Error("Serveren returnerede ikke clientSecret.");

  return data;
}
