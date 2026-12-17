import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const authUrl = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
const authKey = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;
const client = authUrl && authKey ? createClient(authUrl, authKey, {
  auth: { storageKey: "wms-auth-session", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
}) : null;
type AuthState = {
  session: Session | null;
  loading: boolean;
  permissions: string[];
  canEditLayout: boolean;
  login: (username: string, password: string, beforeOpen?: () => Promise<void>) => Promise<void>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<AuthState | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(client));
  const userId = session?.user.id;
  const [accessState, setAccessState] = useState<{ id: string; permissions: string[]; canEditLayout: boolean }>();
  const current = accessState?.id === userId ? accessState : undefined;
  const permissions = current?.permissions ?? ["Home"];
  const canEditLayout = current?.canEditLayout ?? false;
  useEffect(() => {
    let active = true;
    if (!client || !userId) return;
    void Promise.all([
      client.from("profiles").select("role").eq("id", userId).single(),
      client.from("user_permissions").select("permission_name").eq("user_id", userId),
    ]).then(([profile, access]) => {
      if (!active) return;
      const role = profile.data?.role;
      const sections = role === "super_admin"
        ? ["Home", "Inventory", "Racks", "Information", "History", "Accounts", "Settings"]
        : ["Home", ...(access.data?.map((row) => row.permission_name as string) ?? [])];
      setAccessState({ id: userId, permissions: sections,
        canEditLayout: sections.includes("Racks") && ["super_admin", "admin", "member"].includes(role) });
    });
    return () => { active = false; };
  }, [userId]);
  useEffect(() => {
    if (!client) return;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, next) => {
      if (!next) setAccessState(undefined);
      setSession(next);
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);
  const login: AuthState["login"] = async (username, password, beforeOpen) => {
    if (!client || !authUrl || !authKey) throw new Error("Authentication is not configured.");
    const response = await fetch(`${authUrl}/functions/v1/username-login`, {
      method: "POST", headers: { apikey: authKey, "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Login failed.");
    await beforeOpen?.();
    const { error } = await client.auth.setSession(data);
    if (error) throw error;
  };
  const logout = async () => {
    if (!client) return;
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw new Error("Could not sign out securely. Check your connection and try again.");
    setSession(null);
  };
  return <AuthContext.Provider value={{ session, loading, permissions, canEditLayout, login, logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
