import { createClient } from "jsr:@supabase/supabase-js@2";

const RESERVED_MODERATORS = new Set([
  "owner",
  "u00t",
  "zr2",
  "prygz_24",
  "evaanpoops67",
]);

function resolveAllowedOrigin(req: Request): string | null {
  const origin = req.headers.get("Origin");
  if (!origin) return null;

  const configured = (Deno.env.get("ALLOWED_ORIGINS") ?? Deno.env.get("APP_URL") ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

  if (configured.includes(origin)) {
    return origin;
  }

  try {
    const parsed = new URL(origin);
    if (
      (parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) ||
      (parsed.protocol === "https:" &&
        (parsed.hostname.endsWith(".run.app") ||
          parsed.hostname.endsWith(".aistudio.google.com")))
    ) {
      return origin;
    }
  } catch {
    return null;
  }

  return null;
}

function buildCorsHeaders(req: Request): Record<string, string> {
  const allowedOrigin = resolveAllowedOrigin(req);
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
    "Vary": "Origin",
    "Cache-Control": "no-store",
  };
  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
  }
  return headers;
}

const jsonResponse = (req: Request, body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...buildCorsHeaders(req), "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
  }

  if (req.method !== "POST") {
    return jsonResponse(req, { error: "Method not allowed" }, 405);
  }

  try {
    const { loginId } = await req.json();
    if (!loginId || typeof loginId !== "string") {
      return jsonResponse(req, { error: "Login ID is required" }, 400);
    }

    const cleanLoginId = loginId.replace(/[\s-]+/g, "").toUpperCase();
    if (!/^[A-Z0-9]{6,12}$/.test(cleanLoginId)) {
      return jsonResponse(req, { error: "Invalid login ID format" }, 400);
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
      .eq("login_id", cleanLoginId)
      .maybeSingle();

    if (profileErr || !profile) {
      return jsonResponse(req, { error: "Invalid login ID" }, 404);
    }

    if (RESERVED_MODERATORS.has(String(profile.username ?? "").toLowerCase())) {
      return jsonResponse(
        req,
        { error: "Owner account requires signing in with username and password." },
        403,
      );
    }

    const { data: authUser, error: userErr } = await admin.auth.admin.getUserById(profile.id);
    const email = authUser?.user?.email;
    if (userErr || !email) {
      return jsonResponse(req, { error: "Could not create session" }, 500);
    }

    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    const tokenHash = linkData?.properties?.hashed_token;
    if (linkErr || !tokenHash) {
      return jsonResponse(req, { error: "Could not create session" }, 500);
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
      return jsonResponse(req, { error: "Could not verify session" }, 500);
    }

    return jsonResponse(req, {
      accessToken: verifyData.session.access_token,
      refreshToken: verifyData.session.refresh_token,
      expiresIn: verifyData.session.expires_in,
      user: { id: profile.id, username: profile.username },
    }, 200);
  } catch {
    return jsonResponse(req, { error: "Internal error" }, 500);
  }
});
