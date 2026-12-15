import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: corsHeaders,
    });
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Sign in is required" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Server configuration is missing" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const accessToken = authorization.slice("Bearer ".length);
  const verifier = createClient(supabaseUrl, serviceRoleKey);
  const { data: authData, error: authError } = await verifier.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return new Response(JSON.stringify({ error: "Invalid session" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const body = await request.json();
  const forwarded = request.headers.get("x-forwarded-for");
  const ipAddress =
    request.headers.get("cf-connecting-ip")
    || forwarded?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || null;

  const consent = await verifier
    .from("privacy_consents")
    .select("user_id")
    .eq("user_id", authData.user.id)
    .is("revoked_at", null)
    .maybeSingle();

  if (consent.error) {
    return new Response(JSON.stringify({ error: consent.error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!consent.data) {
    return new Response(JSON.stringify({ error: "Privacy consent is required" }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { error: insertError } = await verifier.from("login_events").insert({
    user_id: authData.user.id,
    ip_address: ipAddress,
    country: request.headers.get("x-vercel-ip-country") || request.headers.get("cf-ipcountry"),
    device_id: typeof body.deviceId === "string" ? body.deviceId.slice(0, 100) : null,
    user_agent: typeof body.userAgent === "string" ? body.userAgent.slice(0, 1000) : null,
    platform: typeof body.platform === "string" ? body.platform.slice(0, 200) : null,
    language: typeof body.language === "string" ? body.language.slice(0, 100) : null,
    screen_width: Number.isInteger(body.screenWidth) ? body.screenWidth : null,
    screen_height: Number.isInteger(body.screenHeight) ? body.screenHeight : null,
    timezone: typeof body.timezone === "string" ? body.timezone.slice(0, 100) : null,
  });

  if (insertError) {
    return new Response(JSON.stringify({ error: insertError.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ recorded: true }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
