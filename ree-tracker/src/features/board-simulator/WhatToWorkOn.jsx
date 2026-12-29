// src/features/board-simulator/WhatToWorkOn.jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toDisplaySubject } from '@ree/shared';
import { Button, Card, EmptyState } from '../../components/ui';
import { Play, Shield, Target } from '../../components/ui/icons';
import { drillPreset, launchPractice, topicsPreset } from '../active-recall/presets';
import { missedTopics } from './missedTopics';

const SHOWN = 5; // before Show all

/** One tap to a set on a sitting's weakest topics. `within`: the subject, where the sitting had others. */
export function PractiseWeakest({ subject, topics, within = '' }) {
  const navigate = useNavigate();
  const n = topics.length;
  const s = n === 1 ? '' : 's';
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button variant="secondary" size="sm" onClick={() => launchPractice(navigate, topicsPreset({ subject, topics }))}>
        <Target size={16} strokeWidth={1.75} aria-hidden="true" /> {within ? `Practise ${n} ${within} topic${s}` : `Practise your ${n > 1 ? `${n} ` : ''}weakest topic${s}`}
      </Button>
      <p className="text-xs text-muted2">20 questions from the bank on {n > 1 ? `${topics.slice(0, -1).join(', ')} and ${topics.at(-1)}` : topics[0]}.</p>
    </div>
  );
}

/**
 * What a mock or a battle says to work on: where to start, then the topics missed most. It
 * was every topic under 60% in no order, which for a short mock (about one question a topic)
 * was nearly every question missed, a screen and a half of them on a phone.
 */
export default function WhatToWorkOn({ questions, heading: Heading }) {
  const navigate = useNavigate();
  const [all, setAll] = useState(false);
  const { topics, start, subjects, thin } = missedTopics(questions);
  const mixed = subjects > 1;
  return (
    <Card padding="md" className="flex flex-col gap-4">
      <Heading className="text-base font-semibold text-textMain">What to work on</Heading>
      {!start ? (
        <EmptyState compact icon={Shield} title="No weak topics" description="Every topic in this sitting scored 60% or better." />
      ) : (
        <>
          {mixed && (
            <p className="text-sm text-muted2">
              Start with <span className="text-textMain font-medium">{toDisplaySubject(start.subject)}</span>: {start.right} of {start.total} right
              {start.weight ? `, and it is ${Math.round(start.weight * 100)}% of the board` : ''}.
            </p>
          )}
          <PractiseWeakest subject={start.subject} topics={start.topics} within={mixed ? toDisplaySubject(start.subject) : ''} />
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted2">
              {thin ? 'Topics you missed. Most had one question here, so take them as a hint.' : mixed ? 'Topics under 60%, by subject, most missed first.' : 'Topics under 60%, most missed first.'}
            </p>
            <ul className="flex flex-col divide-y divide-border">
              {(all ? topics : topics.slice(0, SHOWN)).map((t) => (
                <li key={`${t.subject} ${t.name}`} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-sm text-textMain break-words">{t.name}</span>
                    <span className="block text-xs text-muted2 tabular-nums">{mixed && `${toDisplaySubject(t.subject)} · `}{t.right} of {t.total} right</span>
                  </span>
                  <Button size="sm" variant="ghost" aria-label={`Drill ${t.name}`} onClick={() => launchPractice(navigate, drillPreset({ topic: t.name, subject: t.subject }))}>
                    <Play size={14} strokeWidth={1.75} aria-hidden="true" /> Drill
                  </Button>
                </li>
              ))}
            </ul>
            {topics.length > SHOWN && (
              <Button variant="ghost" size="sm" className="self-start" aria-expanded={all} onClick={() => setAll((v) => !v)}>
                {all ? 'Show fewer' : `Show all ${topics.length}`}
              </Button>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
