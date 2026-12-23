import { useEffect, useState } from "react";
import styles from "./RackEditHelper.module.css";

type Selection = { rack: string; key: string | null };

export default function RackEditHelper({ selection }: { selection: Selection }) {
  const [expired, setExpired] = useState<Selection | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(selection), 5000);
    return () => window.clearTimeout(timer);
  }, [selection]);

  if (expired === selection) return null;

  return (
    <div className={styles.hint} data-rack-edit-hint role="status">
      Select <strong>Edit rack</strong> on the toolbar to open all rack settings.
    </div>
  );
}
