import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import styles from "./DeletionConfirmation.module.css";

type DeleteOptions = { title?: string; message: string; confirmLabel?: string };
type Pending = DeleteOptions & { resolve: (confirmed: boolean) => void };
const DeleteContext = createContext<((options: DeleteOptions) => Promise<boolean>) | null>(null);

export function DeletionConfirmationProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const confirmDelete = (options: DeleteOptions) => new Promise<boolean>((resolve) => {
    pendingRef.current?.resolve(false);
    const request = { ...options, resolve };
    pendingRef.current = request;
    setPending(request);
  });
  const close = (confirmed: boolean) => {
    pendingRef.current?.resolve(confirmed);
    pendingRef.current = null;
    setPending(null);
  };
  return (
    <DeleteContext.Provider value={confirmDelete}>
      {children}
      {pending && (
        <div className={styles.backdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) close(false);
        }}>
          <section className={styles.modal} role="alertdialog" aria-modal="true" aria-labelledby="delete-title">
            <button className={styles.close} onClick={() => close(false)} aria-label="Close"><X size={17} /></button>
            <span className={styles.warning}><AlertTriangle size={22} /></span>
            <h2 id="delete-title">{pending.title ?? "Confirm deletion"}</h2>
            <p>{pending.message}</p>
            <div className={styles.actions}>
              <button onClick={() => close(false)}>Cancel</button>
              <button className={styles.delete} onClick={() => close(true)}>
                <Trash2 size={15} /> {pending.confirmLabel ?? "Delete"}
              </button>
            </div>
          </section>
        </div>
      )}
    </DeleteContext.Provider>
  );
}

export function useDeletionConfirmation() {
  const value = useContext(DeleteContext);
  if (!value) throw new Error("useDeletionConfirmation must be used inside DeletionConfirmationProvider");
  return value;
}
