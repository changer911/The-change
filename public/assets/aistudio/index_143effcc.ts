import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const jsonResponse = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const { loginId } = await req.json();
    if (!loginId || typeof loginId !== "string") {
      return jsonResponse({ error: "Login ID is required" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const { data: profile, error: profileErr } = await admin
      .from("profiles")
      .select("id, username")
      .eq("login_id", loginId.trim().toUpperCase())
      .maybeSingle();

    if (profileErr || !profile) {
      return jsonResponse({ error: "Invalid login ID" }, 404);
    }

    const { data: authUser, error: userErr } = await admin.auth.admin.getUserById(profile.id);
    const email = authUser?.user?.email;
    if (userErr || !email) {
      return jsonResponse({ error: "Could not create session" }, 500);
    }

    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    const tokenHash = linkData?.properties?.hashed_token;
    if (linkErr || !tokenHash) {
      return jsonResponse({ error: "Could not create session" }, 500);
    }

    const anon = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );
    const { data: verifyData, error: verifyErr } = await anon.auth.verifyOtp({
      token_hash: tokenHash,
      type: "magiclink",
    });
    if (verifyErr || !verifyData.session) {
      return jsonResponse({ error: "Could not verify session" }, 500);
    }

    return jsonResponse({
      accessToken: verifyData.session.access_token,
      refreshToken: verifyData.session.refresh_token,
      expiresIn: verifyData.session.expires_in,
      user: { id: profile.id, username: profile.username },
    }, 200);
  } catch {
    return jsonResponse({ error: "Internal error" }, 500);
  }
});
