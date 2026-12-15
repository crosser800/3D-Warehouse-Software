const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  let createdUserId: string | undefined;
  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return reply({ error: "Sign in as a super admin to create accounts." }, 401);

    const { username, displayName, email, password, role, warehouses, permissions = ["Home"] } = await request.json();
    if (!Array.isArray(permissions) || permissions.some((p) => !["Home", "Inventory", "Racks", "Information", "History", "Accounts", "Settings"].includes(p))) return reply({ error: "Invalid section permissions." }, 400);
    if (typeof username !== "string" || !/^[a-zA-Z0-9._-]{3,32}$/.test(username.trim()))
      return reply({ error: "Username must be 3–32 characters and use letters, numbers, dots, underscores, or hyphens." }, 400);
    if (typeof displayName !== "string" || !displayName.trim()) return reply({ error: "Display name is required." }, 400);
    if (typeof email !== "string") return reply({ error: "Email must be text." }, 400);
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return reply({ error: "Enter a valid email address or leave it blank." }, 400);
    if (typeof password !== "string" || password.length < 8) return reply({ error: "Password must be at least 8 characters." }, 400);
    if (!["Super Admin", "Admin", "Member", "Viewer"].includes(role)) return reply({ error: "Choose a supported account role." }, 400);
    const warehouseNames = Array.isArray(warehouses) && warehouses.every((name) => typeof name === "string") ? warehouses : [];

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !serviceKey || !anonKey) throw new Error("Account creation is not configured on the server.");

    const callerResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authorization },
    });
    if (!callerResponse.ok) return reply({ error: "Your session is invalid. Sign in again." }, 401);
    const caller = await callerResponse.json();
    const callerProfileResponse = await fetch(`${supabaseUrl}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(caller.id)}&limit=1`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    const callerProfiles = await callerProfileResponse.json();
    if (!callerProfileResponse.ok || callerProfiles?.[0]?.role !== "super_admin")
      return reply({ error: "Only a super admin can create accounts." }, 403);

    const userResponse = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: normalizedEmail || `${username.trim().toLowerCase()}@accounts.warehouse.invalid`,
        password,
        email_confirm: true,
        user_metadata: { username: username.trim(), display_name: displayName.trim() },
      }),
    });
    const userResult = await userResponse.json();
    if (!userResponse.ok) return reply({ error: userResult.msg ?? userResult.message ?? "Could not create the login account." }, userResponse.status);
    createdUserId = userResult.id;

    const profileResponse = await fetch(`${supabaseUrl}/rest/v1/profiles?on_conflict=id`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify({
        id: createdUserId,
        username: username.trim(),
        display_name: displayName.trim(),
        role: role === "Super Admin" ? "super_admin" : role.toLowerCase(),
        warehouse_names: warehouseNames,
      }),
    });
    const profiles = await profileResponse.json();
    if (!profileResponse.ok) throw new Error(profiles.message ?? "Login created, but its profile could not be saved.");
    const accessResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/save_account_profile`, {
      method: "POST", headers: { apikey: anonKey, Authorization: authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ target: createdUserId, username: username.trim(), display_name: displayName.trim(), account_role: role === "Super Admin" ? "super_admin" : role.toLowerCase(), warehouse_names: warehouseNames, permissions }),
    });
    if (!accessResponse.ok) throw new Error("Could not save section permissions. Account creation was rolled back.");
    profiles[0].permissions = permissions;
    return reply({ profile: profiles[0] });
  } catch (error) {
    if (createdUserId) {
      const url = Deno.env.get("SUPABASE_URL");
      const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (url && key) await fetch(`${url}/auth/v1/admin/users/${createdUserId}`, {
        method: "DELETE",
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      }).catch(() => undefined);
    }
    console.error(error);
    return reply({ error: error instanceof Error ? error.message : "Could not create the account." }, 500);
  }
});
