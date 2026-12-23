// src/features/conversion/SearchResults.jsx
//
// What the one search found, under a heading for each kind. A constant shows its
// value here, so looking one up ends at the result.
import { useMemo } from 'react';
import { Button } from '../../components/ui';
import { findAnything } from './everything';

export default function SearchResults({ query, onOpen }) {
  const groups = useMemo(() => findAnything(query), [query]);
  if (groups.length === 0) return <p role="status" className="text-sm text-muted2">Nothing by that name.</p>;
  return (
    <div className="flex flex-col gap-5 min-w-0">
      {groups.map((g) => (
        <section key={g.id} aria-labelledby={`found-${g.id}`} className="flex flex-col gap-1 min-w-0">
          <h3 id={`found-${g.id}`} className="text-sm font-semibold text-muted2">{g.label}</h3>
          <ul className="flex flex-col min-w-0">
            {g.hits.map((h) => (
              <li key={h.key} className="min-w-0">
                <Button variant="ghost" className="w-full text-left h-auto normal-case" onClick={() => onOpen(h.to)}>
                  <span className="flex w-full flex-wrap items-baseline justify-between gap-x-3 min-w-0">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{h.title}</span>
                    <span className="min-w-0 font-normal text-xs text-muted2 tabular-nums [overflow-wrap:anywhere]">{h.detail}</span>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
          {g.more > 0 && <p className="px-3 text-xs text-muted2">And {g.more} more. Type more of the name to narrow it down.</p>}
        </section>
      ))}
    </div>
  );
}
