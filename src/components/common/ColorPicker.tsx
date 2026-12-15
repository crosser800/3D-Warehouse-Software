import styles from "./ColorPicker.module.css";

export default function ColorPicker({ label, description, value, onChange }: {
  label: string;
  description?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={styles.picker}>
      <span><strong>{label}</strong>{description && <small>{description}</small>}</span>
      <span className={styles.control}>
        <i style={{ backgroundColor: value }} />
        <input type="color" value={value} onChange={(event) => onChange(event.target.value)} aria-label={`${label} color`} />
        <code>{value.toUpperCase()}</code>
      </span>
    </label>
  );
}
