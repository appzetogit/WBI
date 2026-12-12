import { Children, useState } from 'react';
import Pagination from './Pagination';

/**
 * Drop-in for <tbody> that shows its rows a page at a time.
 * Rows are sliced after they are built, so indexes and row numbers stay right.
 * One child = one item (wrap an item's extra rows in the same Fragment).
 */
const PagedBody = ({ children, pageSize = 20, ...props }) => {
  const rows = Children.toArray(children);
  const firstKey = rows[0]?.key;
  const [state, setState] = useState({ page: 1, firstKey });
  // A different first row means the list was filtered, sorted or reloaded
  if (state.firstKey !== firstKey) setState({ page: 1, firstKey });

  const pages = pageSize ? Math.ceil(rows.length / pageSize) : 1;
  if (pages <= 1) return <tbody {...props}>{rows}</tbody>;

  const page = Math.min(state.page, pages);
  return (
    <>
      <tbody {...props}>{rows.slice((page - 1) * pageSize, page * pageSize)}</tbody>
      <tfoot>
        <tr>
          <td colSpan={100} className="p-0">
            <Pagination page={page} totalPages={pages} totalItems={rows.length} limit={pageSize}
              onPageChange={(next) => setState({ page: next, firstKey })} activeClass="bg-[#10AFA5] text-white" />
          </td>
        </tr>
      </tfoot>
    </>
  );
};

export default PagedBody;
