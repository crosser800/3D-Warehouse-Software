import HomeDashboard from "../sections/Home";
import styles from "./Home.module.css";

export default function Home({
  onSection,
}: {
  onSection: (name: string) => void;
}) {
  return (
    <div className={styles.section}>
      <HomeDashboard onSection={onSection} />
    </div>
  );
}
