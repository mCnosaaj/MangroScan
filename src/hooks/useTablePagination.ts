import { useEffect, useMemo, useState } from "react";

export function useTablePagination<T>(rows: T[], initialPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const visibleRows = useMemo(
    () => rows.slice((page - 1) * pageSize, page * pageSize),
    [page, pageSize, rows],
  );

  return {
    page,
    pageSize,
    visibleRows,
    setPage,
    resetPage: () => setPage(1),
    setPageSize: (size: number) => {
      setPageSizeState(size);
      setPage(1);
    },
  };
}
