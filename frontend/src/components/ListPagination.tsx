import { useEffect, useState } from 'react';
import { Pagination } from 'antd';

const PAGE_SIZE = 6;

export function useListPagination<T>(items: T[]) {
  const [page, setPage] = useState(1);
  const current = Math.min(page, Math.max(1, Math.ceil(items.length / PAGE_SIZE)));
  useEffect(() => {
    if (page !== current) setPage(current);
  }, [current, page]);

  return {
    rows: items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
    resetPage: () => setPage(1),
    showIndex: (index: number) => {
      if (index >= 0) setPage(Math.floor(index / PAGE_SIZE) + 1);
    },
    pagination: items.length > PAGE_SIZE ? (
      <div className="hs-list-pagination">
        <Pagination
          size="small"
          current={current}
          pageSize={PAGE_SIZE}
          total={items.length}
          showSizeChanger={false}
          showTotal={(total) => `共 ${total} 条`}
          onChange={setPage}
        />
      </div>
    ) : null,
  };
}
