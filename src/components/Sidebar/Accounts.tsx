import { useEffect, useState } from "react";
import {
  Eye,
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
const seed: Account[] = [
  {
    id: "seed-warehouseb",
    username: "warehouseb",
    displayName: "Warehouse B Admin",
    role: "Admin",
    warehouses: ["Warehouse B"],
    permissions: ["Home", "Inventory", "Racks", "Information"],
  },
  {
    id: "seed-admin",
    username: "admin",
    displayName: "System Administrator",
    role: "Super Admin",
    warehouses: [],
    permissions,
  },
];

export default function Accounts({ onHome: _onHome }: { onHome: () => void }) {
  const confirmDelete = useDeletionConfirmation();
  const { session } = useAuth();
  const [accounts, setAccounts] = useState(seed);
  const [selectedId, setSelectedId] = useState("seed-warehouseb");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [warehouses, setWarehouses] = useState<string[]>([]);
  const [savingAccess, setSavingAccess] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  useEffect(() => {
    if (!saveNotice) return;
    const timer = window.setTimeout(() => setSaveNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [saveNotice]);
  const selected =
    accounts.find((account) => account.id === selectedId) ?? accounts[0];
  const [draft, setDraft] = useState({
    username: selected.username,
    displayName: selected.displayName,
    role: selected.role,
    password: "",
  });
  useEffect(() => {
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
        return response.json();
      })
      .then(
        (
          profiles: {
            id: string;
            username: string;
            display_name: string | null;
            role: string;
            warehouse_names: string[] | null;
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
              profile.role === "super_admin" ? permissions : ["Home"],
          }));
          if (mapped.length) {
            setAccounts(mapped);
            setSelectedId(mapped[0].id);
            setDraft({
              username: mapped[0].username,
              displayName: mapped[0].displayName,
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
  }, [session]);
  useEffect(() => {
    if (!session?.access_token) return;
    loadWarehouses(session.access_token)
      .then((rows) => setWarehouses(rows.map((warehouse) => warehouse.name)))
      .catch((reason: unknown) =>
        setLoadError(reason instanceof Error ? reason.message : "Could not load warehouse access points."),
      );
  }, [session?.access_token]);
  const choose = (account: Account) => {
    setSelectedId(account.id);
    setDraft({
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      password: "",
    });
  };
  const edit = (
    field: "username" | "displayName" | "role" | "password",
    value: string,
  ) => setDraft((current) => ({ ...current, [field]: value }));
  const save = async () => {
    setAccounts((current) =>
      current.map((account) =>
        account.id === selected.id
          ? {
              ...account,
              username: draft.username,
              displayName: draft.displayName,
              role: draft.role,
            }
          : account,
      ),
    );
    if (!session?.access_token || selected.id.startsWith("local-")) return;
    const url = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;
    if (!url || !key) return;
    setSavingAccess(true);
    setLoadError("");
    try {
      const response = await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(selected.id)}`, {
        method: "PATCH",
        headers: {
          apikey: key,
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ warehouse_names: selected.warehouses }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message || `Could not save warehouse access (${response.status}).`);
      }
      setSaveNotice({ type: "success", message: "Account access saved successfully." });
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
      username: `newuser${id}`,
      displayName: "New account",
      role: "Member",
      warehouses: [],
      permissions: ["Home"],
    };
    setAccounts((current) => [...current, account]);
    choose(account);
  };
  const deleteAccount = async () => {
    if (!await confirmDelete({ title: "Delete account?", message: `Delete the account “${selected.username}”? This action cannot be undone.`, confirmLabel: "Delete account" })) return;
    setAccounts((current) => current.filter((account) => account.id !== selected.id));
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
      <header className={styles.header}>
        <p>ACCESS CONTROL</p>
        <h1>Account Management</h1>
        <span>
          Create accounts and control access across the warehouse workspace.
        </span>
      </header>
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
          <div className={styles.formGrid}>
            <label>
              Username
              <input
                value={draft.username}
                onChange={(event) => edit("username", event.target.value)}
              />
            </label>
            <label>
              Display name
              <input
                value={draft.displayName}
                onChange={(event) => edit("displayName", event.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={draft.password}
                onChange={(event) => edit("password", event.target.value)}
                placeholder="Enter new password"
              />
            </label>
            <label>
              Role
              <select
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
              <h3>Authority</h3>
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
              onClick={() => edit("password", "")}
            >
              Reset password
            </button>
            <button className={styles.primary} onClick={() => void save()} disabled={savingAccess}>
              {savingAccess ? "Saving…" : "Save account"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
