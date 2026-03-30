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

type SignUpBody = {
  email?: string;
  password?: string;
  fullName?: string;
  phone?: string;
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

async function ensureProviderProfile(
  supabaseAdmin: any,
  {
    userId,
    email,
    fullName,
    phone,
  }: {
    userId: string;
    email: string | null;
    fullName: string | null;
    phone: string | null;
  }
) {
  const now = new Date().toISOString();
  const payload = {
    id: userId,
    role: "provider",
    email: email ?? null,
    full_name: fullName ?? null,
    phone: phone ?? null,
    updated_at: now,
  };

  const { error } = await supabaseAdmin
    .from("profiles")
    .upsert(payload, { onConflict: "id" });

  if (error) throw error;
}

function serializeUser(user: AdminUser | null, fallbackEmail: string) {
  return {
    id: user?.id ?? null,
    email: user?.email ?? fallbackEmail,
    email_confirmed_at:
      user?.email_confirmed_at ?? user?.confirmed_at ?? new Date().toISOString(),
  };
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

    let body: SignUpBody = {};
    try {
      body = (await req.json()) as SignUpBody;
    } catch {
      return json(200, { ok: false, error: "Ugyldig request body." });
    }

    const email = cleanEmail(body?.email);
    const password = String(body?.password || "");
    const fullName = cleanStr(body?.fullName);
    const phone = cleanStr(body?.phone);

    if (!email) return json(200, { ok: false, error: "Email mangler." });
    if (!password || password.length < 6) {
      return json(200, {
        ok: false,
        error: "Adgangskoden skal være mindst 6 tegn.",
      });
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

    // Tjek om telefonnummer allerede er i brug
    const normalizedPhone = phone ? phone.replace(/[\s\-().]/g, "") : null;
    if (normalizedPhone) {
      const { data: existingPhone } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("phone", normalizedPhone)
        .maybeSingle();
      if (existingPhone) {
        return json(200, { ok: false, error: "Dette telefonnummer er allerede registreret. Log ind i stedet." });
      }
    }

    let existingUser = await findAuthUserByEmail(supabaseAdmin, email);

    if (!existingUser) {
      const { data: created, error: createErr } =
        await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            role: "provider",
            full_name: fullName,
            phone,
          },
        });

      if (createErr) {
        return json(200, { ok: false, error: createErr.message || "Signup fejlede." });
      }

      existingUser = (created?.user || null) as AdminUser | null;
    } else {
      const existingRole = await resolveRole(supabaseAdmin, existingUser);
      if (existingRole !== "provider") {
        return json(200, {
          ok: false,
          error: "Denne e-mail bruges allerede af en anden kontotype.",
        });
      }

      // E-mailen er allerede registreret og bekræftet — brugeren skal blot logge ind.
      if (isEmailConfirmed(existingUser)) {
        return json(200, {
          ok: false,
          error: "Denne e-mail er allerede registreret. Log ind i stedet.",
        });
      }

      if (!isEmailConfirmed(existingUser)) {
        const currentMeta =
          existingUser?.user_metadata && typeof existingUser.user_metadata === "object"
            ? existingUser.user_metadata
            : {};

        const { data: updated, error: updateErr } =
          await supabaseAdmin.auth.admin.updateUserById(existingUser.id, {
            email_confirm: true,
            user_metadata: {
              ...currentMeta,
              role: "provider",
              full_name: fullName ?? (currentMeta as any)?.full_name ?? null,
              phone: phone ?? (currentMeta as any)?.phone ?? null,
            },
          });

        if (updateErr) {
          return json(200, {
            ok: false,
            error: updateErr.message || "Kunne ikke bekræfte eksisterende bruger.",
          });
        }

        existingUser = (updated?.user || existingUser) as AdminUser;
      }
    }

    if (!existingUser?.id) {
      return json(500, { ok: false, error: "Kunne ikke oprette bruger." });
    }

    const roleAfter = await resolveRole(supabaseAdmin, existingUser);
    if (roleAfter !== "provider") {
      return json(200, {
        ok: false,
        error: "Kontoen er ikke markeret som mekaniker.",
      });
    }

    await ensureProviderProfile(supabaseAdmin, {
      userId: existingUser.id,
      email,
      fullName,
      phone,
    });

    return json(200, {
      ok: true,
      isProvider: true,
      user: serializeUser(existingUser, email),
    });
  } catch (e: any) {
    return json(500, { ok: false, error: String(e?.message || e) });
  }
});
