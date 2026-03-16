// services/servicebook/actions.js
import { supabase } from "../../supabase";

export async function finalizeServiceBookEntry(args = {}) {
  try {
    const { data, error } = await supabase.functions.invoke("servicebook-finalize-entry", {
      body: args,
    });

    if (error) {
      console.warn("[finalizeServiceBookEntry] edge function fejl:", error.message || error);
      return { ok: false, error };
    }

    return data ?? { ok: true };
  } catch (error) {
    console.warn("[finalizeServiceBookEntry] exception:", error?.message || error);
    return { ok: false, error };
  }
}

export async function suggestNextServiceDate(entryId) {
  try {
    const { data, error } = await supabase.functions.invoke("suggest-next-service", {
      body: { entry_id: entryId },
    });

    if (error) {
      console.warn("[suggestNextServiceDate] edge function fejl:", error.message || error);
      return { ok: false };
    }

    return data ?? { ok: true };
  } catch (error) {
    console.warn("[suggestNextServiceDate] exception:", error?.message || error);
    return { ok: false };
  }
}

export async function notifyOwnerServiceReminders(args = {}) {
  try {
    const { data, error } = await supabase.functions.invoke("notify-owner-service-reminders", {
      body: args,
    });

    if (error) {
      console.warn("[notifyOwnerServiceReminders] edge function fejl:", error.message || error);
      return { ok: false, error };
    }

    return data ?? { ok: true };
  } catch (error) {
    console.warn("[notifyOwnerServiceReminders] exception:", error?.message || error);
    return { ok: false, error };
  }
}

