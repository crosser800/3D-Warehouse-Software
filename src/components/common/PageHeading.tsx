import styles from "./PageHeading.module.css";

export default function PageHeading({ eyebrow, title, description, className = "" }: {
  eyebrow: string;
  title: string;
  description: string;
  className?: string;
}) {
  return <header className={`${styles.heading} ${className}`}>
    <p>{eyebrow}</p>
    <h1>{title}</h1>
    <span>{description}</span>
  </header>;
}
