// One learner's numbers, opened from the podium or a row: their place and
// score, each subject (Overall only), and the small facts the rows leave out,
// under who they are (features/people/ProfileCard).
import { ProgressIndicator } from '../../components/ui';
import ProfileCard from '../people/ProfileCard';

export default function LearnerSheet({ row, label, onClose }) {
  if (!row) return null;
  const place = (
    <p className="text-sm text-muted2 tabular-nums">
      <span className="text-h2 font-bold text-textMain">#{row.rank}</span> · {row.main} {row.unit}
    </p>
  );
  return (
    <ProfileCard key={row.uid} uid={row.uid} name={row.name} avatar={row.avatar} frame={row.frame} eyebrow={label} onClose={onClose} place={place}>
      <div className="flex flex-col gap-5">
        {row.subjects && (
          <ul aria-label="By subject" className="flex flex-col gap-3">
            {row.subjects.map((s) => (
              <li key={s.label} className="flex flex-col gap-1.5">
                <span className="flex justify-between gap-2 text-sm">
                  <span className="text-textMain">{s.label}</span>
                  <span className="tabular-nums text-textMain">{s.value ?? <span className="text-muted2">Too few answers yet</span>}</span>
                </span>
                {s.value != null && <ProgressIndicator size="sm" value={s.value} ariaLabel={`${s.label}: ${s.value} of 100`} />}
              </li>
            ))}
          </ul>
        )}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {row.facts.map(([term, value]) => (
            <div key={term} className="flex flex-col">
              <dt className="text-micro text-muted2">{term}</dt>
              <dd className="text-sm font-semibold text-textMain tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </ProfileCard>
  );
}
