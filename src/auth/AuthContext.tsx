import { createContext, useContext, useState, type ReactNode } from "react";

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(false);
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
      setSession(data);
    } finally {
      setLoading(false);
    }
  };
  const logout = () => {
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
