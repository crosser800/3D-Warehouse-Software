import Icon from "../Sidebar/Icon";
import styles from "../Sidebar/Inventory.module.css";
import { useEffect, useState } from "react";

export default function Pagination({
  page,
  pages,
  onPageChange,
}: {
  page: number;
  pages: number;
  onPageChange: (page: number) => void;
}) {
  const [pageDraft, setPageDraft] = useState(String(page));
  const visiblePages = [page - 2, page - 1, page, page + 1, page + 2];

  useEffect(() => setPageDraft(String(page)), [page]);

  const commitPage = () => {
    const requestedPage = Number(pageDraft);
    if (Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= pages) {
      onPageChange(requestedPage);
    } else {
      setPageDraft(String(page));
    }
  };

  return (
    <div className={styles.pagination}>
      <button disabled={page === 1} onClick={() => onPageChange(page - 1)}>
        <Icon name="chevronLeft" size={18} />
      </button>
      <div className={styles.paginationNumbers}>
        {visiblePages.map((number, index) => number === page ? (
          <input
            key="current-page"
            aria-label={`Current page, page ${page} of ${pages}`}
            inputMode="numeric"
            value={pageDraft}
            onChange={(event) => setPageDraft(event.target.value.replace(/\D/g, ""))}
            onBlur={commitPage}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                commitPage();
                event.currentTarget.blur();
              }
            }}
          />
        ) : number >= 1 && number <= pages ? (
          <button key={number} aria-label={`Go to page ${number}`} onClick={() => onPageChange(number)}>
            {number}
          </button>
        ) : <span className={styles.paginationNumberPlaceholder} key={`empty-${index}`} aria-hidden="true" />)}
      </div>
      <button disabled={page === pages} onClick={() => onPageChange(page + 1)}>
        <Icon name="chevronRight" size={18} />
      </button>
    </div>
  );
}
