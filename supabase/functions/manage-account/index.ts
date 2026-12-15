const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !key || !anon) throw new Error("Account management is not configured.");
    const authorization = request.headers.get("Authorization") || "";
    const callerResponse = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: authorization } });
    if (!callerResponse.ok) return reply({ error: "Sign in again." }, 401);
    const caller = await callerResponse.json();
    const adminHeaders = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
    const profileResponse = await fetch(`${url}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(caller.id)}`, { headers: adminHeaders });
    const profiles = await profileResponse.json();
    if (!profileResponse.ok || profiles[0]?.role !== "super_admin") return reply({ error: "Only super admins can manage accounts." }, 403);
    const { action, id, password } = await request.json();
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return reply({ error: "Invalid account ID." }, 400);
    if (id === caller.id) return reply({ error: "Use another super admin to delete or reset this account." }, 400);
    if (action !== "delete" && action !== "set-password") return reply({ error: "Unsupported account action." }, 400);
    if (action === "set-password" && (typeof password !== "string" || password.length < 8)) return reply({ error: "Password must be at least 8 characters." }, 400);
    const response = await fetch(`${url}/auth/v1/admin/users/${id}`, {
      method: action === "delete" ? "DELETE" : "PUT", headers: adminHeaders,
      ...(action === "set-password" ? { body: JSON.stringify({ password }) } : {}),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      return reply({ error: result.msg || result.message || "Account operation failed." }, response.status);
    }
    return reply({ ok: true });
  } catch (error) {
    console.error(error);
    return reply({ error: "Account operation failed. Check the connection and try again." }, 500);
  }
});
