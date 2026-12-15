import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "./AuthContext";
import styles from "./Login.module.css";
import warehouseLogo from "../assets/Logo-Yellow.png";
import LoginWallpaper from "./LoginWallpaper";

export default function Login() {
  const { login } = useAuth();
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      await login(username, password, () => new Promise((resolve) => {
        window.dispatchEvent(new Event("wms-login-loader-start"));
        window.setTimeout(resolve, 1500);
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <main className={styles.screen}>
      <LoginWallpaper />
      <form className={styles.card} onSubmit={submit}>
        <div className={styles.logo}><img src={warehouseLogo} alt="3D Warehouse" /></div>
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
      </form>
    </main>
  );
}
