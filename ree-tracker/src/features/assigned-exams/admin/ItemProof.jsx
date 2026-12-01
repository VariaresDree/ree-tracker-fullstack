// One question as the reviewer checks it before learners see it (Import pack's
// preview, Proofread): the stem, the choices with the key marked, what keeps
// it from the app's layout, and the explanation as learners read it, folded.
// `children` goes under the explanation: first-try numbers, an Edit button.
import LatexRenderer from '../../../components/LatexRenderer';
import ExplanationBody from '../../quiz/ExplanationBody';
import { StatusPill } from '../../../components/ui';
import { CircleAlert } from '../../../components/ui/icons';

const LETTERS = 'ABCDEF';
/** A problem as the server words it, without its markdown (**Key idea:** reads Key idea:). */
export const plainProblem = (p) => String(p).replace(/\*\*/g, '');

export default function ItemProof({ label, meta, text, options = [], answer, explanation, problems = [], children }) {
  return (
    <li className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-textMain tabular-nums">{label}</span>
        {problems.length > 0 && <StatusPill tone="danger">{problems.length === 1 ? '1 problem' : `${problems.length} problems`}</StatusPill>}
        {meta && <span className="text-xs text-muted2">{meta}</span>}
      </div>
      <div className="text-sm text-textMain leading-relaxed min-w-0 break-words"><LatexRenderer content={text || ''} /></div>
      <ol className="flex flex-col gap-1.5" aria-label="Choices">
        {options.map((o, i) => {
          const isKey = answer != null && o === answer;
          return (
            <li
              key={`${i}-${o}`}
              className="flex items-start gap-2 text-sm rounded-[var(--radius-default)] px-2 py-1.5 border"
              style={isKey
                ? { borderColor: 'color-mix(in srgb, var(--accent-success) 45%, transparent)', background: 'color-mix(in srgb, var(--accent-success) 8%, transparent)' }
                : { borderColor: 'var(--border)' }}
            >
              <span className="font-semibold text-muted2 tabular-nums">{LETTERS[i] || i + 1}</span>
              <span className="min-w-0 flex-1 text-textMain break-words"><LatexRenderer content={o} inline /></span>
              {isKey && <span className="text-xs font-medium" style={{ color: 'var(--accent-success)' }}>Key</span>}
            </li>
          );
        })}
      </ol>
      {problems.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm" aria-label="Problems with this item">
          {problems.map((p) => (
            <li key={p} className="flex items-start gap-2" style={{ color: 'var(--accent-danger)' }}>
              <CircleAlert size={14} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0" /> <span>{plainProblem(p)}</span>
            </li>
          ))}
        </ul>
      )}
      {explanation ? (
        <details className="group text-sm">
          <summary className="cursor-pointer select-none text-muted2 font-medium hover:text-textMain">Explanation</summary>
          <div className="mt-2 border-t border-border pt-2 text-textMain leading-relaxed min-w-0"><ExplanationBody text={explanation} /></div>
        </details>
      ) : <p className="text-sm text-muted2">No explanation yet.</p>}
      {children}
    </li>
  );
}
