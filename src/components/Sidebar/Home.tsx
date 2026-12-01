import Dashboard from "../Dashboard/Dashboard";
import styles from "./Home.module.css";

export default function Home({
  onSection: _onSection,
}: {
  onSection: (name: string) => void;
}) {
  return (
    <div className={styles.section}>
      <Dashboard />
    </div>
  );
}
