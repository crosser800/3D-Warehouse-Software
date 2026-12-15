import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./RackOverview.module.css";

type InspectorAccordionProps = {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  headerAction?: ReactNode;
  children: ReactNode;
};

/** Collapsible section for inspector and configuration property groups. */
export default function InspectorAccordion({
  title,
  badge,
  defaultOpen = true,
  headerAction,
  children,
}: InspectorAccordionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <section className={styles.propertyAccordion}>
      <div className={styles.propertyAccordionHeader}>
        <button
          type="button"
          className={styles.propertyAccordionTrigger}
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((current) => !current)}
        >
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`${styles.propertyAccordionChevron} ${open ? styles.propertyAccordionChevronOpen : ""}`}
          />
          <span>{title}</span>
          {badge && <b>{badge}</b>}
        </button>
        {headerAction}
      </div>
      {open && (
        <div id={contentId} className={styles.propertyAccordionBody}>
          {children}
        </div>
      )}
    </section>
  );
}
