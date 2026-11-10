const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST")
    return Response.json(
      { error: "Method not allowed" },
      { status: 405, headers: corsHeaders },
    );

  try {
    const { username, password } = await request.json();
    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return Response.json(
        { error: "Username and password are required." },
        { status: 400, headers: corsHeaders },
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !serviceKey || !anonKey)
      throw new Error("Supabase function secrets are not configured.");

    const profileUrl = new URL("/rest/v1/profiles", supabaseUrl);
    profileUrl.search = new URLSearchParams({
      select: "id,username",
      username: `eq.${username.trim()}`,
      limit: "1",
    }).toString();
    const profileResponse = await fetch(profileUrl, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    const profiles = await profileResponse.json();
    const profile = Array.isArray(profiles) ? profiles[0] : null;
    if (!profile)
      return Response.json(
        { error: "Invalid username or password." },
        { status: 401, headers: corsHeaders },
      );

    const userResponse = await fetch(
      `${supabaseUrl}/auth/v1/admin/users/${profile.id}`,
      {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      },
    );
    const user = await userResponse.json();
    if (!user.email)
      return Response.json(
        { error: "This account has no login email." },
        { status: 401, headers: corsHeaders },
      );

    const tokenResponse = await fetch(
      `${supabaseUrl}/auth/v1/token?grant_type=password`,
      {
        method: "POST",
        headers: { apikey: anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, password }),
      },
    );
    const token = await tokenResponse.json();
    if (!tokenResponse.ok)
      return Response.json(
        { error: "Invalid username or password." },
        { status: 401, headers: corsHeaders },
      );
    return Response.json(token, {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: "Unable to sign in." },
      { status: 500, headers: corsHeaders },
    );
  }
});
