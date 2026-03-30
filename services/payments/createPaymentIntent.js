// services/payments/createPaymentIntent.js
import { supabase } from "../../supabase";
import { toFunctionInvokeError } from "../_shared/utils";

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

  if (error) throw (await toFunctionInvokeError(error, "Serverfejl"));

  if (!data?.clientSecret) throw new Error("Serveren returnerede ikke clientSecret.");

  return data;
}
