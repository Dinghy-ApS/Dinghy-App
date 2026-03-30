import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Role = "owner" | "provider" | null;

type AdminUser = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
  app_metadata?: Record<string, unknown> | null;
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function cleanStr(value: unknown): string | null {
  const s = typeof value === "string" ? value.trim() : "";
  return s ? s : null;
}

function cleanEmail(value: unknown): string | null {
  const s = cleanStr(value);
  return s ? s.toLowerCase() : null;
}

function normalizeRole(value: unknown): Role {
  const s = String(value || "")
    .trim()
    .toLowerCase();
  if (s === "owner" || s === "provider") return s;
  return null;
}

function isEmailConfirmed(user: AdminUser | null): boolean {
  return !!(user?.email_confirmed_at || user?.confirmed_at);
}

async function findAuthUserByEmail(
  supabaseAdmin: any,
  email: string
): Promise<AdminUser | null> {
  const target = String(email || "").toLowerCase();
  if (!target) return null;

  const perPage = 200;
  let page = 1;

  while (page <= 100) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error) throw error;

    const users = Array.isArray(data?.users) ? data.users : [];
    const found = users.find((u: any) => String(u?.email || "").toLowerCase() === target);
    if (found) return found as AdminUser;

    if (users.length < perPage) break;
    page += 1;
  }

  return null;
}

async function resolveRole(
  supabaseAdmin: any,
  user: AdminUser | null
): Promise<Role> {
  if (!user?.id) return null;

  const metaRole = normalizeRole(
    user?.user_metadata?.role ?? user?.app_metadata?.role
  );
  if (metaRole) return metaRole;

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  return normalizeRole(profile?.role);
}

async function ensureProviderRoleInProfile(
  supabaseAdmin: any,
  userId: string,
  email: string | null
) {
  const now = new Date().toISOString();
  const payload = {
    id: userId,
    role: "provider",
    email: email ?? null,
    updated_at: now,
  };

  const { error } = await supabaseAdmin
    .from("profiles")
    .upsert(payload, { onConflict: "id" });

  if (error) throw error;
}

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }
    if (req.method !== "POST") {
      return json(405, { ok: false, error: "Kun POST er tilladt." });
    }

    const apiKey =
      req.headers.get("apikey") ||
      req.headers.get("Authorization")?.replace("Bearer ", "");

    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!apiKey || apiKey !== anonKey) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL =
      Deno.env.get("HARBORHUB_SUPABASE_URL") ??
      Deno.env.get("SUPABASE_URL") ??
      "";
    const SERVICE_ROLE_KEY =
      Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ??
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
      "";

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      return json(500, {
        ok: false,
        error:
          "Mangler env: (HARBORHUB_SUPABASE_URL eller SUPABASE_URL) + (HARBORHUB_SUPABASE_SERVICE_ROLE_KEY eller SUPABASE_SERVICE_ROLE_KEY).",
      });
    }

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      return json(200, { ok: false, isProvider: false, error: "Ugyldig request body." });
    }

    const email = cleanEmail(body?.email);
    if (!email) {
      return json(200, { ok: false, isProvider: false, error: "Email mangler." });
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      global: {
        headers: {
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const user = await findAuthUserByEmail(supabaseAdmin, email);
    if (!user?.id) {
      return json(200, { ok: false, isProvider: false, error: "Bruger ikke fundet." });
    }

    const role = await resolveRole(supabaseAdmin, user);
    if (role !== "provider") {
      return json(200, {
        ok: false,
        isProvider: false,
        error: "Kontoen er ikke en mekaniker-konto.",
      });
    }

    if (!isEmailConfirmed(user)) {
      const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
        email_confirm: true,
      });

      if (updateErr) {
        return json(200, {
          ok: false,
          isProvider: true,
          error: updateErr.message || "Kunne ikke bekræfte email.",
        });
      }
    }

    await ensureProviderRoleInProfile(supabaseAdmin, user.id, email);

    return json(200, {
      ok: true,
      isProvider: true,
      alreadyConfirmed: isEmailConfirmed(user),
    });
  } catch (e: any) {
    return json(500, { ok: false, isProvider: false, error: String(e?.message || e) });
  }
});
