import { deepStrictEqual as assertEquals } from "node:assert/strict";

let handle: (request: Request) => Promise<Response>;
const serve = Deno.serve;
Deno.serve = ((handler: typeof handle) => { handle = handler; return {}; }) as typeof Deno.serve;
await import("./index.ts");
Deno.serve = serve;
const caller = "10000000-0000-4000-8000-000000000001";
const target = "10000000-0000-4000-8000-000000000002";

Deno.test("account administration rejects non-admins and uses real Auth operations", async () => {
  const originalFetch = globalThis.fetch;
  const env = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ANON_KEY"];
  const previous = env.map(key => Deno.env.get(key));
  Deno.env.set(env[0], "https://test.invalid"); Deno.env.set(env[1], "service-test"); Deno.env.set(env[2], "anon-test");
  let role = "member";
  const calls: { method: string; body: string | undefined }[] = [];
  globalThis.fetch = (async (input, init) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: caller });
    if (url.includes("/rest/v1/profiles")) return Response.json([{ role }]);
    if (url.includes("/auth/v1/admin/users/")) {
      calls.push({ method: init?.method || "GET", body: init?.body as string | undefined });
      return Response.json({ id: target });
    }
    throw new Error(`Unexpected request: ${url}`);
  }) as typeof fetch;
  const request = (body: unknown) => handle(new Request("https://test.invalid", { method:"POST", headers:{Authorization:"Bearer caller", "Content-Type":"application/json"},body:JSON.stringify(body) }));
  try {
    assertEquals((await request({action:"delete",id:target})).status,403);
    assertEquals(calls.length,0);
    role = "super_admin";
    assertEquals((await request({action:"delete",id:caller})).status,400);
    assertEquals((await request({action:"set-password",id:target,password:"short"})).status,400);
    assertEquals((await request({action:"delete",id:target})).status,200);
    assertEquals(calls[0].method,"DELETE");
    assertEquals((await request({action:"set-password",id:target,password:"long-password"})).status,200);
    assertEquals(calls[1],{method:"PUT",body:JSON.stringify({password:"long-password"})});
  } finally {
    globalThis.fetch = originalFetch;
    env.forEach((key,index)=>previous[index] === undefined ? Deno.env.delete(key) : Deno.env.set(key,previous[index]!));
  }
});
