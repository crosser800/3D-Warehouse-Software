import { useEffect, useState } from "react";
import { X } from "lucide-react";
import Icon from "./Icon";
import styles from "./History.module.css";
import { useAuth } from "../../auth/AuthContext";
import PageHeading from "../common/PageHeading";

type HistoryRow = {
  id: number;
  action: string;
  username: string | null;
  created_at: string;
};
const historyUrl = import.meta.env.VITE_HISTORY_SUPABASE_URL as
  string | undefined;
const historyKey = import.meta.env.VITE_HISTORY_SUPABASE_KEY as
  string | undefined;

export default function History({ onHome: _onHome }: { onHome: () => void }) {
  const { session } = useAuth();
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  useEffect(() => { setPage(1); }, [startDate, endDate, userSearch]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    if (!historyUrl || !historyKey) {
      setError("History database is not configured.");
      setLoading(false);
      return () => controller.abort();
    }
    const url = new URL("/rest/v1/history_logs", historyUrl);
    const search = new URLSearchParams({
      select: "id,action,username,created_at",
      order: "created_at.desc",
      limit: String(pageSize),
      offset: String((page - 1) * pageSize),
    });
    if (startDate) search.set("created_at", `gte.${new Date(startDate).toISOString()}`);
    if (endDate) search.append("created_at", `lte.${new Date(endDate).toISOString()}`);
    if (userSearch.trim()) search.set("username", `ilike.*${userSearch.trim().replace(/[*,()]/g, "")}*`);
    url.search = search.toString();
    fetch(url, {
      signal: controller.signal,
      headers: {
        apikey: historyKey,
        Authorization: `Bearer ${session?.access_token || historyKey}`,
        Prefer: "count=exact",
      },
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            response.status === 401 || response.status === 403
              ? "History access requires an authenticated Supabase session."
              : `History request failed (${response.status}).`,
          );
        const range = response.headers.get("content-range");
        const count = Number(range?.split("/")[1]);
        setTotalCount(Number.isFinite(count) ? count : 0);
        return response.json() as Promise<HistoryRow[]>;
      })
      .then(setRows)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load history.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [endDate, page, session?.access_token, startDate, userSearch]);
  return (
    <div className={styles.history}>
      <PageHeading className={styles.header} eyebrow="WORKSPACE ACTIVITY" title="History" description="Recent actions recorded by the warehouse system." />
      <div className={styles.filters}>
        <label>From date and time<input type="datetime-local" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label>To date and time<input type="datetime-local" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        <label>User<input type="search" placeholder="Search user" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} /></label>
        <button type="button" className={styles.clearButton} aria-label="Clear filters" title="Clear filters" onClick={() => { setStartDate(""); setEndDate(""); setUserSearch(""); }}><span className={styles.clearText}>Clear</span><X className={styles.clearIcon} size={17} aria-hidden="true" /></button>
        <span className={styles.resultCount}>{totalCount.toLocaleString()} record{totalCount === 1 ? "" : "s"}</span>
      </div>
      <div className={styles.panel}>
        <div className={styles.head}>
          <span>Action</span>
          <span>User</span>
          <span>Details</span>
          <span>Date and time</span>
        </div>
        {loading && <div className={styles.status}>Loading history…</div>}
        {!loading && !error && !rows.length && (
          <div className={styles.empty}>No history records found.</div>
        )}
        {!loading &&
          !error &&
          rows.map((row) => (
            <div className={styles.row} key={row.id}>
              <span className={styles.action}>
                <Icon name="history" size={16} />
                {row.action}
              </span>
              <span className={styles.user}>{row.username || "System"}</span>
              <span>Warehouse activity</span>
              <span className={styles.date}>
                {new Date(row.created_at).toLocaleString()}
              </span>
            </div>
          ))}
      </div>
      {!loading && !error && totalCount > 0 && <div className={styles.pagination}><button disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {totalPages}</span><button disabled={page === totalPages} onClick={() => setPage((current) => current + 1)}>Next</button></div>}
      {error && <div className={styles.error}>{error}</div>}
    </div>
  );
}
