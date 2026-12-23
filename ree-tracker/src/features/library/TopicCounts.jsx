// src/features/library/TopicCounts.jsx
//
// How many questions each topic has, by subject, after the questions themselves.
import { toDisplaySubject } from '@ree/shared';
import { useStore } from '../../store/useStore';
import { Card, Grid } from '../../components/ui';

export default function TopicCounts({ counts }) {
  const topics = useStore((s) => s.dynamicTOS) || {};
  return (
    <section aria-labelledby="topic-counts" className="flex flex-col gap-3">
      <h3 id="topic-counts" className="text-h3 text-textMain">Questions by topic</h3>
      <Grid kind="cards" gap="sm">
        {['Mathematics', 'ESAS', 'EE'].map((subject) => (
          // Up to 280px, then the list scrolls.
          <Card key={subject} variant="inset" padding="sm" className="flex flex-col gap-2 max-h-[280px] min-w-0">
            <p className="text-eyebrow">{subject}</p>
            <ul className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-2 flex flex-col gap-1.5">
              {(topics[subject] || []).map((topic) => {
                const n = counts?.[`${toDisplaySubject(subject)}_${topic}`] || 0;
                return (
                  <li key={topic} className="flex justify-between gap-3 text-sm">
                    <span className={`min-w-0 [overflow-wrap:anywhere] ${n > 0 ? 'text-textMain' : 'text-muted2'}`}>{topic}</span>
                    <span className="shrink-0 text-muted2 tabular-nums">{n.toLocaleString()}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </Grid>
    </section>
  );
}
