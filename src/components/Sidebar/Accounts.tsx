import { useEffect, useEffectEvent, useState } from "react";
import {
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import styles from "./Accounts.module.css";
import { useAuth } from "../../auth/AuthContext";
import { loadWarehouses } from "../../data/rackStorage";
import { useDeletionConfirmation } from "../common/DeletionConfirmation";
import PageHeading from "../common/PageHeading";

type Role = "Super Admin" | "Admin" | "Member" | "Viewer";
type Account = {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  warehouses: string[];
  permissions: string[];
};
const permissions = [
  "Home",
  "Inventory",
  "Racks",
  "Information",
  "History",
  "Accounts",
  "Settings",
];
const emptyAccount: Account = { id: "", username: "", displayName: "Select an account", role: "Member", warehouses: [], permissions: [] };

export default function Accounts({ onHome: _onHome }: { onHome: () => void }) {
  const confirmDelete = useDeletionConfirmation();
  const { session } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [warehouses, setWarehouses] = useState<string[]>([]);
  const [savingAccess, setSavingAccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  useEffect(() => {
    if (!saveNotice) return;
    const timer = window.setTimeout(() => setSaveNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [saveNotice]);
  const selected =
    accounts.find((account) => account.id === selectedId) ?? accounts[0] ?? emptyAccount;
  const [draft, setDraft] = useState({
    username: selected.username,
    displayName: selected.displayName,
    email: "",
    role: selected.role,
    password: "",
  });
  const loadAccountsEffect = useEffectEvent(() => {
    const url = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;
    if (!url || !key || !session?.access_token) {
      setLoading(false);
      return;
    }
    const headers = {
      apikey: key,
      Authorization: `Bearer ${session.access_token}`,
    };
    fetch(
      `${url}/rest/v1/profiles?select=id,username,display_name,role,warehouse_names&order=username.asc`,
      { headers },
    )
      .then(async (response) => {
        if (!response.ok)
          throw new Error(`Could not load accounts (${response.status}).`);
        const profiles = await response.json();
        const access = await fetch(`${url}/rest/v1/user_permissions?select=user_id,permission_name`, { headers });
        if (!access.ok) throw new Error("Could not load account permissions.");
        const permissions = await access.json() as { user_id: string; permission_name: string }[];
        return profiles.map((profile: { id: string }) => ({ ...profile, permissions: permissions.filter((row) => row.user_id === profile.id).map((row) => row.permission_name) }));
      })
      .then(
        (
          profiles: {
            id: string;
            username: string;
            display_name: string | null;
            role: string;
            warehouse_names: string[] | null;
            permissions: string[];
          }[],
        ) => {
          const mapped = profiles.map((profile) => ({
            id: profile.id,
            username: profile.username,
            displayName: profile.display_name || profile.username,
            role:
              profile.role === "super_admin"
                ? ("Super Admin" as Role)
                : profile.role === "admin"
                  ? ("Admin" as Role)
                  : profile.role === "viewer"
                    ? ("Viewer" as Role)
                    : ("Member" as Role),
            warehouses: profile.warehouse_names || [],
            permissions:
              profile.role === "super_admin" ? permissions : profile.permissions,
          }));
          if (mapped.length) {
            setAccounts(mapped);
            setSelectedId(mapped[0].id);
            setDraft({
              username: mapped[0].username,
              displayName: mapped[0].displayName,
              email: "",
              role: mapped[0].role,
              password: "",
            });
          }
        },
      )
      .catch((reason: unknown) =>
        setLoadError(
          reason instanceof Error ? reason.message : "Could not load accounts.",
        ),
      )
      .finally(() => setLoading(false));
  });
  useEffect(() => loadAccountsEffect(), [session?.user.id]);
  const loadWarehousesEffect = useEffectEvent(() => {
    if (!session?.access_token) return;
    loadWarehouses(session.access_token)
      .then((rows) => setWarehouses(rows.map((warehouse) => warehouse.name)))
      .catch((reason: unknown) =>
        setLoadError(reason instanceof Error ? reason.message : "Could not load warehouse access points."),
      );
  });
  useEffect(() => loadWarehousesEffect(), [session?.user.id]);
  const choose = (account: Account) => {
    setSelectedId(account.id);
    setDraft({
      username: account.username,
      displayName: account.displayName,
      email: "",
      role: account.role,
      password: "",
    });
  };
  const edit = (
    field: "username" | "displayName" | "email" | "role" | "password",
    value: string,
  ) => setDraft((current) => ({ ...current, [field]: value }));
  const save = async () => {
    if (!selected.id || savingAccess) return;
    if (!selected.id.startsWith("local-") && draft.password) { setSaveNotice({ type: "error", message: "Use Set password to apply the new password separately." }); return; }
    if (selected.id.startsWith("local-")) {
      if (!session?.access_token) {
        setSaveNotice({ type: "error", message: "Sign in as a super admin to create accounts." });
        return;
      }
      const url = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
      const key = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;
      if (!url || !key) {
        setSaveNotice({ type: "error", message: "Warehouse Supabase is not configured." });
        return;
      }
      setSavingAccess(true);
      setLoadError("");
      try {
        const response = await fetch(`${url}/functions/v1/create-account`, {
          method: "POST",
          headers: { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ ...draft, warehouses: selected.warehouses, permissions: selected.permissions }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Could not create account (${response.status}).`);
        const profile = result.profile;
        const created: Account = {
          id: profile.id,
          username: profile.username,
          displayName: profile.display_name || profile.username,
          role: profile.role === "super_admin" ? "Super Admin" : profile.role === "admin" ? "Admin" : profile.role === "viewer" ? "Viewer" : "Member",
          warehouses: profile.warehouse_names || [],
          permissions: profile.role === "super_admin" ? permissions : profile.permissions,
        };
        setAccounts((current) => current.map((account) => account.id === selected.id ? created : account));
        setSelectedId(created.id);
        setDraft({ username: created.username, displayName: created.displayName, email: "", role: created.role, password: "" });
        setSaveNotice({ type: "success", message: "Account created in the warehouse Supabase project." });
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : "Could not create account.";
        setLoadError(message);
        setSaveNotice({ type: "error", message });
      } finally {
        setSavingAccess(false);
      }
      return;
    }
    if (!session?.access_token || selected.id.startsWith("local-")) return;
    const url = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;
    if (!url || !key) return;
    setSavingAccess(true);
    setLoadError("");
    try {
      const response = await fetch(`${url}/rest/v1/rpc/save_account_profile`, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ target: selected.id, username: draft.username.trim(), display_name: draft.displayName.trim(), account_role: draft.role === "Super Admin" ? "super_admin" : draft.role.toLowerCase(), warehouse_names: selected.warehouses, permissions: selected.permissions }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message || `Could not save warehouse access (${response.status}).`);
      }
      const profile = await response.json();
      setAccounts((current) => current.map((account) => account.id === selected.id ? { ...account, username: profile.username, displayName: profile.display_name, role: draft.role } : account));
      setSaveNotice({ type: "success", message: "Account details and access saved." });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not save warehouse access.";
      setLoadError(message);
      setSaveNotice({ type: "error", message });
    } finally {
      setSavingAccess(false);
    }
  };
  const toggle = (field: "permissions" | "warehouses", value: string) =>
    setAccounts((current) =>
      current.map((account) =>
        account.id === selected.id
          ? {
              ...account,
              [field]: account[field].includes(value)
                ? account[field].filter((item) => item !== value)
                : [...account[field], value],
            }
          : account,
      ),
    );
  const visible = accounts.filter((account) =>
    `${account.username} ${account.displayName} ${account.role}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const add = () => {
    const id = `local-${Date.now()}`;
    const account: Account = {
      id,
      username: "",
      displayName: "New account",
      role: "Member",
      warehouses: [],
      permissions: ["Home"],
    };
    setAccounts((current) => [...current, account]);
    setSelectedId(account.id);
    setDraft({ username: "", displayName: "", email: "", role: "Member", password: "" });
  };
  const manageAccount = async (action: "delete" | "set-password") => {
    if (!session?.access_token) throw new Error("Sign in again.");
    const url = import.meta.env.VITE_HISTORY_SUPABASE_URL;
    const key = import.meta.env.VITE_HISTORY_SUPABASE_KEY;
    const response = await fetch(`${url}/functions/v1/manage-account`, {
      method: "POST", headers: { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action, id: selected.id, ...(action === "set-password" ? { password: draft.password } : {}) }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Account operation failed.");
  };
  const setPassword = async () => {
    setSavingAccess(true);
    try {
      await manageAccount("set-password");
      edit("password", "");
      setSaveNotice({ type: "success", message: "Password changed." });
    } catch (error) { setSaveNotice({ type: "error", message: error instanceof Error ? error.message : "Password change failed." }); }
    finally { setSavingAccess(false); }
  };
  const deleteAccount = async () => {
    if (!await confirmDelete({ title: "Delete account?", message: `Delete the account “${selected.username}”? This action cannot be undone.`, confirmLabel: "Delete account" })) return;
    setSavingAccess(true);
    try {
      if (!selected.id.startsWith("local-")) await manageAccount("delete");
      const remaining = accounts.filter((account) => account.id !== selected.id);
      setAccounts(remaining);
      choose(remaining[0] ?? emptyAccount);
      setSaveNotice({ type: "success", message: "Account deleted." });
    } catch (error) { setSaveNotice({ type: "error", message: error instanceof Error ? error.message : "Account deletion failed." }); }
    finally { setSavingAccess(false); }
  };
  return (
    <div className={styles.accounts}>
      {saveNotice && (
        <button className={`${styles.saveToast} ${saveNotice.type === "success" ? styles.saveToastSuccess : styles.saveToastError}`}
          onClick={() => setSaveNotice(null)} aria-live="polite">
          <strong>{saveNotice.type === "success" ? "Saved" : "Save failed"}</strong>
          <span>{saveNotice.message}</span>
        </button>
      )}
      <PageHeading className={styles.header} eyebrow="ACCESS CONTROL" title="Account Management" description="Create accounts and control access across the warehouse workspace." />
      <div className={styles.summary}>
        {(["Super Admin", "Admin", "Member", "Viewer"] as Role[]).map(
          (role) => (
            <div className={styles.summaryCard} key={role}>
              <div className={styles.summaryIcon}>
                {role === "Super Admin" ? (
                  <ShieldCheck />
                ) : role === "Admin" ? (
                  <KeyRound />
                ) : role === "Member" ? (
                  <Users />
                ) : (
                  <Eye />
                )}
              </div>
              <div>
                <span>{role}s</span>
                <strong>
                  {accounts.filter((account) => account.role === role).length}
                </strong>
              </div>
            </div>
          ),
        )}
      </div>
      <div className={styles.workspace}>
        <section className={styles.accountList}>
          <div className={styles.sectionTitle}>
            <div>
              <p>ACCOUNTS</p>
              <h2>Users</h2>
            </div>
            <button className={styles.primary} onClick={add}>
              + Add account
            </button>
          </div>
          <input
            className={styles.search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search username or name..."
          />
          {loading && <p className={styles.status}>Loading accounts…</p>}
          {loadError && <p className={styles.error}>{loadError}</p>}
          {!loading &&
            visible.map((account) => (
              <button
                className={`${styles.accountRow} ${account.id === selected.id ? styles.selected : ""}`}
                onClick={() => choose(account)}
                key={account.id}
              >
                <span className={styles.avatar}>
                  {account.displayName.slice(0, 1)}
                </span>
                <span>
                  <strong>{account.displayName}</strong>
                  <small>@{account.username}</small>
                </span>
                <em>{account.role}</em>
              </button>
            ))}
        </section>
        <section className={styles.details}>
          <div className={styles.sectionTitle}>
            <div>
              <p>ACCOUNT DETAILS</p>
              <h2>{selected.displayName}</h2>
            </div>
            <button className={styles.iconButton} title="Upload profile image">
              <Upload size={17} />
            </button>
          </div>
          <fieldset disabled={!selected.id || savingAccess} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <div className={styles.formGrid}>
            <label>
              <span>Username <span className={styles.requiredMark} aria-label="required">*</span></span>
              <input
                required
                value={draft.username}
                onChange={(event) => edit("username", event.target.value)}
              />
            </label>
            <label>
              <span>Display name <span className={styles.requiredMark} aria-label="required">*</span></span>
              <input
                required
                value={draft.displayName}
                onChange={(event) => edit("displayName", event.target.value)}
              />
            </label>
            {selected.id.startsWith("local-") && <label>
              Email
              <input type="email" value={draft.email} onChange={(event) => edit("email", event.target.value)} placeholder="name@company.com" />
            </label>}
            <label>
              <span>Password {selected.id.startsWith("local-") && <span className={styles.requiredMark} aria-label="required">*</span>}</span>
              <span className={styles.passwordField}>
                <input
                  type={showPassword ? "text" : "password"}
                  value={draft.password}
                  required={selected.id.startsWith("local-")}
                  onChange={(event) => edit("password", event.target.value)}
                  placeholder={selected.id.startsWith("local-") ? "At least 8 characters" : "Enter new password"}
                />
                <button
                  className={styles.passwordToggle}
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
            <label>
              <span>Role <span className={styles.requiredMark} aria-label="required">*</span></span>
              <select
                required
                value={draft.role}
                onChange={(event) => edit("role", event.target.value)}
              >
                {(["Super Admin", "Admin", "Member", "Viewer"] as Role[]).map(
                  (role) => (
                    <option key={role}>{role}</option>
                  ),
                )}
              </select>
            </label>
          </div>
          <div className={styles.accessGrid}>
            <div>
              <h3>Workspace sections</h3>
              <p>Controls navigation. Roles and warehouse access govern data operations.</p>
              {permissions.map((permission) => (
                <label className={styles.check} key={permission}>
                  <input
                    type="checkbox"
                    checked={selected.permissions.includes(permission)}
                    onChange={() => toggle("permissions", permission)}
                  />
                  {permission}
                </label>
              ))}
            </div>
            <div>
              <h3>Access points</h3>
              {warehouses.map((warehouse) => (
                <label className={styles.check} key={warehouse}>
                  <input
                    type="checkbox"
                    checked={selected.warehouses.includes(warehouse)}
                    onChange={() => toggle("warehouses", warehouse)}
                  />
                  {warehouse}
                </label>
              ))}
              {!warehouses.length && <p className={styles.status}>No accessible warehouses.</p>}
            </div>
          </div>
          <div className={styles.actions}>
            <button
              className={styles.danger}
              onClick={() => void deleteAccount()}
            >
              <Trash2 size={16} /> Delete
            </button>
            <button
              className={styles.secondary}
              disabled={selected.id.startsWith("local-") || draft.password.length < 8}
              onClick={() => void setPassword()}
            >
              Set password
            </button>
            <button className={styles.primary} onClick={() => void save()} disabled={savingAccess}>
              {savingAccess ? "Saving…" : "Save account"}
            </button>
          </div>
          </fieldset>
        </section>
      </div>
    </div>
  );
}
