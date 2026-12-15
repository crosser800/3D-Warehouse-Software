import Dashboard from "../Dashboard/Dashboard";
import styles from "./Home.module.css";
import PageHeading from "../common/PageHeading";

export default function Home({
  onSection: _onSection,
}: {
  onSection: (name: string) => void;
}) {
  return (
    <div className={styles.section}>
      <PageHeading eyebrow="WORKSPACE OVERVIEW" title="Home" description="Your warehouse operations at a glance." />
      <Dashboard />
    </div>
  );
}
