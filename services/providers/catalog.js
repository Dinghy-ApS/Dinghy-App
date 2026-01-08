// services/providers/catalog.js
import { supabase } from "../../supabase";
import { T } from "./tables";

/**
 * app_meta: key (text PK), value (jsonb)
 * value kan være: { catalog: [...] } eller direkte [...]
 */
export async function getAvailableServices() {
  const { data, error } = await supabase
    .from(T.appMeta)
    .select("value")
    .eq("key", "service_catalog")
    .maybeSingle();

  if (error) {
    console.warn("[getAvailableServices] app_meta fejl:", error?.message);
    return [];
  }

  const v = data?.value;
  if (Array.isArray(v)) return v;
  if (v && Array.isArray(v.catalog)) return v.catalog;
  return [];
}
