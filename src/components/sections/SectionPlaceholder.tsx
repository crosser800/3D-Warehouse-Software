export default function SectionPlaceholder({
  name,
  icon,
  onHome,
}: {
  name: string;
  icon: string;
  onHome: () => void;
}) {
  return (
    <div className="empty panel">
      <div>{icon}</div>
      <h2>{name} workspace</h2>
      <p>
        This section is ready for your warehouse workflows. Use the Home
        dashboard for today’s live operational overview.
      </p>
      <button className="primary" onClick={onHome}>
        Back to dashboard
      </button>
    </div>
  );
}
