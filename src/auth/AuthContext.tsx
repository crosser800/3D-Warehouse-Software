import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Session = {
  access_token: string;
  refresh_token: string;
  user: { email?: string };
};
type AuthState = {
  session: Session | null;
  loading: boolean;
  login: (email: string, password: string, beforeOpen?: () => Promise<void>) => Promise<void>;
  logout: () => void;
};
const AuthContext = createContext<AuthState | null>(null);
const authUrl = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
const authKey = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;
const sessionKey = "wms-auth-session";

function readSession(): Session | null {
  try {
    const session = JSON.parse(localStorage.getItem(sessionKey) || "null") as Session | null;
    return session?.access_token && session.refresh_token && session.user ? session : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readSession);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      const saved = readSession();
      if (!saved || !authUrl || !authKey) {
        if (active) {
          localStorage.removeItem(sessionKey);
          setSession(null);
          setLoading(false);
        }
        return;
      }
      try {
        const response = await fetch(`${authUrl}/auth/v1/user`, {
          headers: { apikey: authKey, Authorization: `Bearer ${saved.access_token}` },
        });
        let restored = saved;
        if (!response.ok) {
          const refresh = await fetch(`${authUrl}/auth/v1/token?grant_type=refresh_token`, {
            method: "POST",
            headers: { apikey: authKey, "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: saved.refresh_token }),
          });
          if (!refresh.ok) throw new Error("Session expired");
          restored = await refresh.json() as Session;
        }
        if (active) {
          localStorage.setItem(sessionKey, JSON.stringify(restored));
          setSession(restored);
        }
      } catch {
        if (active) {
          localStorage.removeItem(sessionKey);
          setSession(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void restoreSession();
    return () => { active = false; };
  }, []);

  const login = async (email: string, password: string, beforeOpen?: () => Promise<void>) => {
    if (!authUrl || !authKey)
      throw new Error("Supabase authentication is not configured.");
    setLoading(true);
    try {
      const response = await fetch(`${authUrl}/functions/v1/username-login`, {
        method: "POST",
        headers: { apikey: authKey, "Content-Type": "application/json" },
        body: JSON.stringify({ username: email, password }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error_description || data.msg || "Login failed.");
      await beforeOpen?.();
      localStorage.setItem(sessionKey, JSON.stringify(data));
      setSession(data);
    } finally {
      setLoading(false);
    }
  };
  const logout = () => {
    localStorage.removeItem(sessionKey);
    setSession(null);
  };
  return (
    <AuthContext.Provider
      value={{ session, loading, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
