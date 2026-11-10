import { useState } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { useAuth } from "./AuthContext";
import styles from "./Login.module.css";

export default function Login() {
  const { login, masterLogin, loading } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      await login(username, password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Login failed.");
    }
  };
  return (
    <main className={styles.screen}>
      <form className={styles.card} onSubmit={submit}>
        <div className={styles.logo}>
          <KeyRound size={23} />
        </div>
        <p className={styles.eyebrow}>WMS ACCESS</p>
        <h1>Welcome back</h1>
        <p className={styles.sub}>
          Sign in to access warehouse accounts and history.
        </p>
        <label>
          Username
          <input
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
            placeholder="Your username"
          />
        </label>
        <label>
          Password
          <span className={styles.passwordField}>
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              placeholder="Your password"
            />
            <button
              type="button"
              className={styles.passwordToggle}
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              title={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </span>
        </label>
        {error && <p className={styles.error}>{error}</p>}
        <button className={styles.primary} disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </button>
        <div className={styles.divider}>TESTING ONLY</div>
        <button type="button" className={styles.master} onClick={masterLogin}>
          <ShieldCheck size={17} /> Enter master testing mode
        </button>
        <small className={styles.note}>
          Testing mode does not bypass Supabase database permissions.
        </small>
      </form>
    </main>
  );
}
