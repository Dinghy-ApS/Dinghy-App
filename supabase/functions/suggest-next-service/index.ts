// supabase/functions/suggest-next-service/index.ts
//
// Kald: POST med Bearer-token + JSON body { entry_id }
// Henter bådens servicehistorik → spørger OpenAI → skriver next_due_date på entry
//
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4?target=deno";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

/** Kalder OpenAI chat completions og returnerer rå tekst-svar */
async function askOpenAI(apiKey: string, systemPrompt: string, userPrompt: string): Promise<string | null> {
  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.1,
      max_tokens: 80,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!resp.ok) {
    console.warn("[suggest-next-service] OpenAI HTTP", resp.status);
    return null;
  }

  const data = await resp.json().catch(() => null);
  return String(data?.choices?.[0]?.message?.content ?? "").trim() || null;
}

/** Parser "YYYY-MM-DD" ud af OpenAI-svar. Returnerer null hvis ugyldigt. */
function extractDate(raw: string | null): string | null {
  if (!raw) return null;
  const m = raw.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (!m) return null;

  const d = new Date(`${m[0]}T00:00:00Z`);
  if (isNaN(d.getTime())) return null;

  // Skal være i fremtiden og maks 10 år fra nu
  const now = Date.now();
  const ts = d.getTime();
  if (ts <= now) return null;
  if (ts > now + 10 * 365.25 * 24 * 3600 * 1000) return null;

  return m[0];
}

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

  const SUPABASE_URL       = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_ROLE_KEY   = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ANON_KEY           = Deno.env.get("SUPABASE_ANON_KEY")!;
  const OPENAI_API_KEY     = Deno.env.get("OPENAI_API_KEY");

  if (!OPENAI_API_KEY) return json({ error: "OPENAI_API_KEY ikke konfigureret" }, 500);

  // Auth
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  const authedClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await authedClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);

  const ownerId = userData.user.id;
  const body = await req.json().catch(() => ({}));
  const entryId = String(body?.entry_id ?? "").trim();
  if (!entryId) return json({ error: "entry_id er påkrævet" }, 400);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // Hent den nye entry + dens båd
  const { data: entry, error: entryErr } = await admin
    .from("service_entries")
    .select("id, title, category_key, category_root, work_notes, entry_date, next_due_date, boat_id, milestones, service_entry_materials(*)")
    .eq("id", entryId)
    .eq("owner_id", ownerId)
    .single();

  if (entryErr || !entry) return json({ error: "Entry ikke fundet" }, 404);

  // Hvis der allerede er en next_due_date, skip (mekaniker har allerede sat den)
  if (entry.next_due_date) {
    return json({ ok: true, skipped: true, reason: "next_due_date allerede sat", next_due_date: entry.next_due_date });
  }

  // Hent båd-info
  const { data: boat } = await admin
    .from("boats")
    .select("name, model, year, engine_type")
    .eq("id", entry.boat_id)
    .maybeSingle();

  // Hent de seneste 10 serviceentries på båden (historik)
  const { data: history } = await admin
    .from("service_entries")
    .select("title, category_key, category_root, entry_date, next_due_date, work_notes")
    .eq("boat_id", entry.boat_id)
    .neq("id", entryId)
    .order("entry_date", { ascending: false })
    .limit(10);

  // Byg kontekst-streng
  const boatDesc = [
    boat?.name,
    boat?.model,
    boat?.year ? `(${boat.year})` : null,
    boat?.engine_type ? `motor: ${boat.engine_type}` : null,
  ].filter(Boolean).join(" ") || "ukendt båd";

  const historyDesc = (history ?? []).map((h) =>
    `- ${h.title} (${String(h.entry_date).slice(0, 10)})${h.next_due_date ? ` → næste: ${h.next_due_date}` : ""}`
  ).join("\n") || "Ingen tidligere service";

  const materials = Array.isArray(entry.service_entry_materials)
    ? entry.service_entry_materials.map((m: any) => m.product_name).filter(Boolean).join(", ")
    : "";

  const today = new Date().toISOString().slice(0, 10);

  const systemPrompt = `Du er en marin service-assistent. Din opgave er at estimere hvornår næste service bør udføres.
Svar KUN med en dato i formatet YYYY-MM-DD — intet andet. Ingen forklaring, ingen tekst.
Basér svaret på typiske serviceintervaller for den pågældende servicetype og evt. historikmønstret.
Hvis du er i tvivl, brug 12 måneder fra i dag som standard.
I dag er ${today}.`;

  const userPrompt = `Båd: ${boatDesc}
Ny service udført: ${entry.title}${entry.work_notes ? ` — ${entry.work_notes}` : ""}${materials ? ` (materialer: ${materials})` : ""}
Udført: ${String(entry.entry_date).slice(0, 10)}
Kategori: ${entry.category_key ?? entry.category_root ?? "ukendt"}

Tidligere service på denne båd:
${historyDesc}

Hvornår bør næste service af typen "${entry.title}" udføres?`;

  const rawAnswer = await askOpenAI(OPENAI_API_KEY, systemPrompt, userPrompt);
  const suggestedDate = extractDate(rawAnswer);

  if (!suggestedDate) {
    console.warn("[suggest-next-service] Ugyldigt svar fra OpenAI:", rawAnswer);
    return json({ ok: false, reason: "Kunne ikke parse dato fra OpenAI-svar", raw: rawAnswer });
  }

  // Skriv next_due_date på entry
  const { error: updateErr } = await admin
    .from("service_entries")
    .update({ next_due_date: suggestedDate, updated_at: new Date().toISOString() })
    .eq("id", entryId);

  if (updateErr) {
    console.error("[suggest-next-service] Update fejl:", updateErr.message);
    return json({ ok: false, error: updateErr.message }, 500);
  }

  console.log(`[suggest-next-service] ${entry.title} → next_due_date: ${suggestedDate}`);
  return json({ ok: true, next_due_date: suggestedDate });
});
