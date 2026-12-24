import { useMemo, useState } from 'react';
import { cn } from './cn';
import { ChevronDown, ChevronUp, ChevronsUpDown } from './icons';

// Responsive data table. Renders a real <table> from `sm` up (sortable headers,
// hover rows) and reflows to stacked label/value cards on mobile. Columns:
//   { key, label, align?('left'|'right'|'center'), sortable?, render?(row), sortAccessor?(row),
//     wrap? (long text: two lines on a phone card instead of one cut off) }
// `phoneRow(row)` replaces the phone card's label/value pairs, for a long list whose
// rows say themselves in a line or two. Such a table has many columns, so its cards stay
// until it has 48rem of its own, not of the window: the sidebar takes 18 of that.
export function DataTable({
  columns = [],
  rows = [],
  initialSort = null, // { key, dir: 'asc'|'desc' }
  onRowClick,
  rowKey,
  emptyMessage = 'No records yet.',
  className,
  phoneRow,
}) {
  const [sort, setSort] = useState(initialSort);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    const acc = col.sortAccessor || ((r) => r[sort.key]);
    const way = sort.dir === 'desc' ? -1 : 1;
    return [...rows].sort((a, b) => {
      const av = acc(a);
      const bv = acc(b);
      // Nothing to compare goes last, whichever way it's sorted.
      if (av == null || bv == null) return (av == null) - (bv == null);
      if (typeof av === 'number' && typeof bv === 'number') return way * (av - bv);
      return way * String(av).localeCompare(String(bv));
    });
  }, [rows, sort, columns]);

  const toggleSort = (key) =>
    setSort((prev) =>
      prev && prev.key === key
        ? prev.dir === 'asc'
          ? { key, dir: 'desc' }
          : null
        : { key, dir: 'asc' }
    );

  const keyOf = (r, i) => (rowKey ? rowKey(r) : r.id ?? i);
  // A clickable row opens from the keyboard too (Enter or Space on the row
  // itself, not on a control inside it). It used to be mouse-only.
  const rowProps = (r) => (onRowClick
    ? {
        tabIndex: 0,
        onClick: () => onRowClick(r),
        onKeyDown: (e) => {
          if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
          e.preventDefault();
          onRowClick(r);
        },
      }
    : {});
  const alignCls = (a) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left');

  if (!rows.length) {
    return <div className={cn('text-sm text-muted2 py-8 text-center', className)}>{emptyMessage}</div>;
  }

  return (
    <div className={cn('w-full', phoneRow && '@container', className)}>
      {/* Desktop / tablet: semantic table */}
      <table className={cn('hidden w-full border-collapse', phoneRow ? '@3xl:table' : 'sm:table')}>
        <thead>
          <tr className="border-b border-border">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn(
                  'py-2.5 px-3 text-micro font-mono uppercase tracking-[0.14em] text-muted font-medium',
                  alignCls(col.align)
                )}
                aria-sort={sort?.key === col.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                {col.sortable ? (
                  <button
                    type="button"
                    onClick={() => toggleSort(col.key)}
                    className={cn(
                      'inline-flex items-center gap-1 hover:text-textMain transition-colors',
                      col.align === 'right' && 'flex-row-reverse'
                    )}
                  >
                    {col.label}
                    {sort?.key === col.key ? (
                      sort.dir === 'asc' ? <ChevronUp size={13} /> : <ChevronDown size={13} />
                    ) : (
                      <ChevronsUpDown size={13} className="opacity-40" />
                    )}
                  </button>
                ) : (
                  col.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr
              key={keyOf(r, i)}
              {...rowProps(r)}
              className={cn(
                'border-b border-border/60 last:border-0 transition-colors',
                onRowClick && 'cursor-pointer hover:bg-surface2/40'
              )}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={cn('py-3 px-3 text-sm text-textMain tabular-nums align-middle', alignCls(col.align))}
                >
                  {col.render ? col.render(r) : r[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Mobile: stacked cards */}
      <div className={cn('flex flex-col gap-2', phoneRow ? '@3xl:hidden' : 'sm:hidden')}>
        {sorted.map((r, i) => (
          <div
            key={keyOf(r, i)}
            {...rowProps(r)}
            role={onRowClick ? 'button' : undefined}
            className={cn(
              'rounded-[var(--radius-default)] border border-border bg-surface2/30 p-3 flex flex-col gap-1.5',
              onRowClick && 'cursor-pointer active:bg-surface2/60'
            )}
          >
            {phoneRow ? phoneRow(r) : columns.map((col) => (
              <div key={col.key} className="flex items-center justify-between gap-3">
                <span className="text-micro font-mono uppercase tracking-wider text-muted shrink-0">{col.label}</span>
                <span className={cn('text-sm text-textMain text-right tabular-nums min-w-0', col.wrap ? 'line-clamp-2 break-words' : 'truncate')}>
                  {col.render ? col.render(r) : r[col.key]}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
