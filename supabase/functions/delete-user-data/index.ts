// supabase/functions/delete-user-data/index.ts
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Slet alt indhold i en "folder" i Storage (best-effort rekursivt).
 */
async function deleteFolder(
  supabaseAdmin: any,
  bucket: string,
  path: string
) {
  const toDelete: string[] = [];
  const stack: string[] = [String(path || "").replace(/\/+$/, "")];

  while (stack.length) {
    const dir = stack.pop()!;
    const { data, error } = await supabaseAdmin.storage
      .from(bucket)
      .list(dir, { limit: 1000 });

    if (error || !data || data.length === 0) continue;

    for (const item of data) {
      const name = item?.name;
      if (!name) continue;

      // “Folder-ish” items returneres ofte uden metadata/id
      const isFolderish = !item?.metadata && !item?.id;
      const full = `${dir}/${name}`;

      if (isFolderish) stack.push(full);
      else toDelete.push(full);
    }
  }

  // batch remove
  const chunkSize = 1000;
  for (let i = 0; i < toDelete.length; i += chunkSize) {
    const chunk = toDelete.slice(i, i + chunkSize);
    const { error } = await supabaseAdmin.storage.from(bucket).remove(chunk);
    if (error) {
      // best-effort
    }
  }

  return { deleted: toDelete.length };
}

serve(async (req) => {
  try {
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }
    if (req.method !== "POST") {
      return json(405, { ok: false, error: "Kun POST er tilladt." });
    }

    // ✅ Env: brug dine navne, men fallback til Supabase standard envs
    const SUPABASE_URL =
      Deno.env.get("HARBORHUB_SUPABASE_URL") ??
      Deno.env.get("SUPABASE_URL") ??
      "";

    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    const SERVICE_ROLE_KEY =
      Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ??
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
      "";

    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SERVICE_ROLE_KEY) {
      return json(500, {
        ok: false,
        error:
          "Mangler env: (HARBORHUB_SUPABASE_URL eller SUPABASE_URL) + SUPABASE_ANON_KEY + (HARBORHUB_SUPABASE_SERVICE_ROLE_KEY eller SUPABASE_SERVICE_ROLE_KEY).",
      });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return json(401, {
        ok: false,
        error: "Login kræves (mangler Authorization: Bearer <token>).",
      });
    }

    // Client som repræsenterer brugeren (validerer JWT -> får uid)
    const supabaseUser = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data: userData, error: userErr } = await supabaseUser.auth.getUser();
    const user = userData?.user ?? null;

    if (userErr || !user) {
      return json(401, { ok: false, error: "Ugyldig session/JWT." });
    }

    const uid = user.id;

    // OPGAVE 5: En bruger må kun slette sig selv.
    // Hvis der sendes et requestedUid der afviger fra JWT-uid → tjek admin-rolle.
    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const requestedUid = body?.uid ?? null;
    if (requestedUid && requestedUid !== uid) {
      // Kun admins må slette andre brugere — tjek via service-role client
      const supabaseAdmin0 = createClient(
        Deno.env.get("HARBORHUB_SUPABASE_URL") ?? Deno.env.get("SUPABASE_URL") ?? "",
        Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
      );
      const { data: profile } = await supabaseAdmin0
        .from("profiles")
        .select("role")
        .eq("id", uid)
        .single();
      if (profile?.role !== "admin") {
        return json(403, { ok: false, error: "Du kan kun slette din egen konto." });
      }
    }

    // Admin client (bypasser RLS + kan slette auth user)
    // ✅ Sæt både apikey + Authorization for at være “bulletproof”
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

    // confirm=true kræves (body allerede læst ovenfor)
    if (body?.confirm !== true) {
      return json(400, { ok: false, error: "Mangler confirm=true i body." });
    }

    const progress: any = {
      uid,
      db: null,
      storage: {},
      authUserDeleted: false,
      warnings: [],
    };

    // 1) DB cleanup
    const { data: dbRes, error: dbErr } = await supabaseAdmin.rpc(
      "delete_user_data",
      { p_uid: uid }
    );

    if (dbErr) {
      return json(500, {
        ok: false,
        error: "DB delete_user_data() fejlede.",
        dbErr,
      });
    }
    progress.db = dbRes ?? null;

    // 2) Storage cleanup
    const BUCKETS_TO_CLEAN: Array<{ bucket: string; prefix: string }> = [
      { bucket: "avatars", prefix: uid }, // matcher `${uid}/avatar.jpg`
      { bucket: "boats", prefix: uid }, // matcher `${uid}/<timestamp>_<rand>.jpg`
      // tilføj flere hvis nødvendigt:
      // { bucket: "jobImages", prefix: "<requestId>" }
    ];

    for (const b of BUCKETS_TO_CLEAN) {
      try {
        progress.storage[`${b.bucket}:${b.prefix}`] = await deleteFolder(
          supabaseAdmin,
          b.bucket,
          b.prefix
        );
      } catch (e) {
        progress.warnings.push(
          `Storage cleanup warning (${b.bucket}/${b.prefix}): ${String(
            e?.message || e
          )}`
        );
      }
    }

    // 3) Slet auth user til sidst
    const { error: delAuthErr } = await supabaseAdmin.auth.admin.deleteUser(uid);
    if (delAuthErr) {
      return json(500, {
        ok: false,
        error: "Kunne ikke slette auth user.",
        delAuthErr,
        progress,
      });
    }
    progress.authUserDeleted = true;

    return json(200, { ok: true, progress });
  } catch (e) {
    return json(500, { ok: false, error: String(e?.message || e) });
  }
});
