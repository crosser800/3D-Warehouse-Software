import styles from "./SectionPage.module.css";
export default function SectionPage({
  name,
  icon,
  onHome,
}: {
  name: string;
  icon: string;
  onHome: () => void;
}) {
  return (
    <section className={styles.page}>
      <div className={styles.icon}>{icon}</div>
      <h2>{name} workspace</h2>
      <p>
        This section is ready for your warehouse workflows. Use the Home
        dashboard for today’s live operational overview.
      </p>
      <button onClick={onHome}>Back to dashboard</button>
    </section>
  );
}
