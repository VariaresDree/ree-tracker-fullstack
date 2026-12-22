// src/features/analytics/sections/SubjectAccuracy.jsx
// Accuracy per board subject (deep/subject-radar) against the pass mark, and a
// set on the lowest.
import { toDisplaySubject } from '@ree/shared';
import { adaptivePreset } from '../../active-recall/presets';
import { useDeepAnalytics } from '../useDeepAnalytics';
import { MarkBar } from '../../../components/ui/MarkBar';
import { passBar } from '../passBar';
import { DeepStatus, PractiseLink, SectionCard } from './shared';
import { lowestSubject } from './nextSteps';

export default function SubjectAccuracy() {
  const { data, status, retry } = useDeepAnalytics('subject-radar');
  const lowest = lowestSubject(data?.items);
  return (
    <SectionCard eyebrow="Subjects" title="Accuracy by subject, in all">
      <DeepStatus status={status} retry={retry}>
        <div className="flex flex-col gap-3">
          {data?.items?.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {data.items.map((s) => (
                <li key={s.subject} className="flex flex-col gap-1.5">
                  <span className="flex justify-between gap-3 text-sm">
                    <span className="font-medium text-textMain">{toDisplaySubject(s.subject)}</span>
                    <span className="font-semibold text-textMain tabular-nums">{s.accuracy}%</span>
                  </span>
                  <MarkBar {...passBar(s.accuracy)} />
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted2">Answer questions in each subject to compare them.</p>}
          {lowest && (
            <PractiseLink preset={adaptivePreset({ subject: lowest.subject, count: 20 })}>
              Practise {toDisplaySubject(lowest.subject)}, your lowest
            </PractiseLink>
          )}
        </div>
      </DeepStatus>
    </SectionCard>
  );
}
