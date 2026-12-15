import styles from "../Sidebar/Inventory.module.css";
import { Grid2X2, Package } from "lucide-react";

export default function Categories({
  categories,
  images,
  selected,
  onSelect,
}: {
  categories: readonly string[];
  images: Record<string, string>;
  selected: string;
  onSelect: (name: string) => void;
}) {
  return (
    <aside className={styles.categories}>
      <p>Categories</p>
      <div className={styles.categoryList}>
        {categories.map((name) => (
          <button
            className={selected === name ? styles.categoryActive : ""}
            onClick={() => onSelect(name)}
            key={name}
            aria-label={name}
          >
            <span>
              {images[name] ? (
                <img src={images[name]} alt="" />
              ) : name === "All" ? (
                <Grid2X2 size={25} />
              ) : (
                <Package size={25} />
              )}
            </span>
            <small>{name}</small>
          </button>
        ))}
      </div>
    </aside>
  );
}
