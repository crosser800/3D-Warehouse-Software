import Icon from "../Sidebar/Icon";
import styles from "../Sidebar/Inventory.module.css";

export default function Pagination({
  page,
  pages,
  onPageChange,
}: {
  page: number;
  pages: number;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className={styles.pagination}>
      <button disabled={page === 1} onClick={() => onPageChange(page - 1)}>
        <Icon name="chevronLeft" size={18} />
      </button>
      <span>
        Page <b>{page}</b> of <b>{pages}</b>
      </span>
      <button disabled={page === pages} onClick={() => onPageChange(page + 1)}>
        <Icon name="chevronRight" size={18} />
      </button>
    </div>
  );
}
