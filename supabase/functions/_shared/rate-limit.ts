type SupabaseAdminClient = {
  from: (table: string) => any;
};

type EnforceUserRateLimitArgs = {
  admin: SupabaseAdminClient;
  userId: string;
  functionName: string;
  maxPerMinute: number;
};

export async function enforceUserRateLimit({
  admin,
  userId,
  functionName,
  maxPerMinute,
}: EnforceUserRateLimitArgs): Promise<Response | null> {
  const windowStartIso = new Date(Date.now() - 60_000).toISOString();

  const rl = await admin
    .from("function_request_logs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("function_name", functionName)
    .gte("created_at", windowStartIso);

  if (rl.error) {
    console.log(`[${functionName}] rate-limit query error:`, rl.error.message);
  } else if ((rl.count ?? 0) >= maxPerMinute) {
    return new Response(
      JSON.stringify({
        error: "Too many requests",
        retryAfter: 60,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": "60",
        },
      }
    );
  }

  const log = await admin.from("function_request_logs").insert({
    user_id: userId,
    function_name: functionName,
  });

  if (log.error) {
    console.log(`[${functionName}] rate-limit insert error:`, log.error.message);
  }

  return null;
}
