// src/components/HeatmapChart.jsx
import React, { useState, useMemo } from 'react';
import { toDisplaySubject, masteryBand, boardPaceSeconds, GENERAL_AVERAGE } from '@ree/shared';
import { useStore } from '../store/useStore';
import { EmptyState, Panel, SegmentedControl } from './ui';
import { Flame, LayoutGrid, Timer, Target } from './ui/icons';

const normKey = (s) => String(s || '').trim().toLowerCase();

const SUBJECTS = ['Mathematics', 'ESAS', 'EE'].map((s) => ({ value: s, label: toDisplaySubject(s) }));
const VIEW_MODES = ['mastery', 'accuracy', 'speed'];
const VIEW_LABEL = { mastery: 'Mastery', accuracy: 'Accuracy', speed: 'Speed' };
const VIEW_ICON = { mastery: Target, accuracy: Flame, speed: Timer };
const MASTERY_STYLE = {
  mastered: { bg: 'bg-reeGreen/10 border-reeGreen/40', text: 'text-reeGreen-text' },
  // Cyan, between mastered (green) and developing (amber). It was Tailwind's
  // raw green-400: no theme token, and 1.9:1 as text on the light theme.
  proficient: { bg: 'bg-reeCyan/10 border-reeCyan/30', text: 'text-reeCyan-text' },
  developing: { bg: 'bg-reeAmber/10 border-reeAmber/30', text: 'text-reeAmber-text' },
  novice: { bg: 'bg-reeRed/10 border-reeRed/40', text: 'text-reeRed-text' },
};

// `onDrillTopic(topic, subject)` makes each row a button that starts a
// targeted drill on that topic.
//
// One compact row per answered topic (name and status on the left, the figure
// on the right), in a list that grows with the page. They were 72px tiles in a
// box that scrolled on its own inside the page: on a phone the panel's header
// and pickers left it room for four or five topics. Topics with no answers are
// small chips under them, all showing, not a screen of "No data yet".
function HeatmapChart({ stats, onDrillTopic }) {
  const [activeTab, setActiveTab] = useState('Mathematics');
  // BKT P(mastery) is the headline signal (roadmap 3.5) — default view.
  const [viewMode, setViewMode] = useState('mastery');

  // Narrow selector, not `useStore()`. Zustand v5 compares the whole state
  // object with Object.is and every set() produces a new one, so subscribing to
  // the root re-rendered this component on EVERY recordAttempt, syncStatus flip
  // and syncQueue push — and this one sits on Progress › Topics.
  const dynamicTOS = useStore((s) => s.dynamicTOS);
  const safeTOS = dynamicTOS || NO_TOPICS;
  // One empty map for every render: a fresh `{}` rebuilt the index below.
  const microTopics = stats?.microTopics || NO_TOPICS;

  // Case/whitespace-insensitive index so a stored subtopic still matches its TOS
  // label instead of silently rendering an empty tile.
  const microByNorm = useMemo(() => {
    const m = {};
    for (const [k, v] of Object.entries(microTopics)) m[normKey(k)] = v;
    return m;
  }, [microTopics]);

  // Memoized so it doesn't re-map + re-sort the whole TOS on every render —
  // the viewMode toggle doesn't affect this list at all.
  const displayedTopics = useMemo(
    () =>
      (safeTOS[activeTab] || [])
        .map((topicName) => ({
          name: topicName,
          data: microByNorm[normKey(topicName)] || { attempts: 0, correct: 0, totalTime: 0, mastery: null, masteryN: 0 },
        }))
        .sort((a, b) => b.data.attempts - a.data.attempts),
    [safeTOS, activeTab, microByNorm],
  );

  // The board's own pace for the subject (Mathematics 180 s, ESAS 144 s, EE
  // 216 s). It read 144 s for Mathematics, ESAS's pace, so a Math topic at a
  // comfortable 2:50 per item was flagged as a speed risk.
  const targetLimit = boardPaceSeconds(activeTab) ?? 144;
  const answeredTopics = displayedTopics.filter((t) => t.data.attempts > 0);
  const unanswered = displayedTopics.filter((t) => t.data.attempts === 0);
  const title =
    // "by topic": these are the board's topics; subtopics are the tagged ones
    // inside them (Practice, Progress › Syllabus).
    viewMode === 'accuracy' ? 'Accuracy by topic'
    : viewMode === 'speed' ? `Speed vs ${targetLimit}s limit`
    : 'Mastery by topic';

  return (
    <Panel
      icon={VIEW_ICON[viewMode]}
      eyebrow="Topic mastery"
      title={title}
      bodyClassName="flex flex-col gap-3"
      action={
        <div className="flex gap-1 shrink-0" role="group" aria-label="Heatmap metric">
          {VIEW_MODES.map((mode) => {
            const on = viewMode === mode;
            return (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                aria-pressed={on}
                className={`text-xs px-2.5 py-1.5 rounded-lg border cursor-pointer font-medium transition-colors touch-target inline-flex items-center justify-center ${
                  on
                    ? 'bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] border-[color-mix(in_srgb,var(--accent)_45%,transparent)] text-[var(--accent-text)]'
                    : 'border-border bg-surface2 hover:bg-surface3 text-muted'
                }`}
              >
                {VIEW_LABEL[mode]}
              </button>
            );
          })}
        </div>
      }
    >
      {/* The subject picker: arrow keys between subjects, 44px on touch. It
          was a role=tab row with no arrow keys and no panel, 30px tall. */}
      <SegmentedControl
        size="sm"
        fullWidth
        label="Subject"
        value={activeTab}
        onChange={setActiveTab}
        options={SUBJECTS}
        className="shrink-0"
      />

      {viewMode === 'mastery' && answeredTopics.length > 0 && (
        <p className="text-xs text-muted2">
          Mastery reads your recent answers in each topic, allowing for lucky guesses. The board&rsquo;s pass mark is {PASS_MARK}% right.
        </p>
      )}

      {answeredTopics.length > 0 && (
      <ul className="flex flex-col gap-1.5" aria-label={`${toDisplaySubject(activeTab)} topics`}>
        {answeredTopics.map((item) => {
          const hasData = item.data.attempts > 0;
          const pct = hasData ? Math.round((item.data.correct / item.data.attempts) * 100) : 0;
          // Average over ONLY the attempts that had plausible timing (corrupt
          // 0ms/inflated rows are excluded server-side), not all attempts —
          // otherwise the average is diluted toward zero.
          const timedCount = item.data.timedAttempts || 0;
          const avgTime = timedCount > 0 ? Math.round(item.data.totalTime / 1000 / timedCount) : 0;
          // BKT P(mastery): server-authoritative, null until first observation.
          // The tile shows the EFFECTIVE value — decayed for the days since the
          // topic was last practised — and flags a topic whose band has slipped.
          const storedMastery = item.data.mastery;
          const masteryVal = item.data.masteryEffective ?? storedMastery;
          const masteryHasData = (item.data.masteryN || 0) > 0 && masteryVal != null;

          let bgClass = 'bg-bg/60 border-border opacity-50';
          let textClass = 'text-muted';
          let metricDisplay = '—';
          let subLabel = 'No data yet';
          let detail = null; // the mastery view: what it means in answers

          if (viewMode === 'mastery') {
            if (masteryHasData) {
              metricDisplay = `${Math.round(masteryVal * 100)}%`;
              // The shared BKT bands (@ree/shared MASTERY_BANDS).
              const band = masteryBand(masteryVal);
              const styled = MASTERY_STYLE[band.key];
              bgClass = styled.bg; textClass = styled.text;
              // What the number means in answers, and how far the pass mark is
              // (2026-11-13: honest mastery read as a verdict with no target).
              const lately = recentAccuracy(masteryVal);
              subLabel = band.label;
              const short = PASS_MARK - lately;
              detail = `About ${lately}% right lately${short > 0 ? `, ${short} point${short === 1 ? '' : 's'} short of ${PASS_MARK}%` : ''}`;
              const storedBand = masteryBand(storedMastery);
              if (storedBand && storedBand.key !== band.key) {
                const days = item.data.daysSincePractice;
                subLabel = `${band.label} · fading${days ? ` (${days}d)` : ''}`;
              }
            }
          } else if (hasData) {
            if (viewMode === 'accuracy') {
              metricDisplay = `${pct}%`;
              subLabel = `${item.data.correct} / ${item.data.attempts} correct`;
              if (pct >= 85) { bgClass = 'bg-reeGreen/10 border-reeGreen/40'; textClass = 'text-reeGreen-text'; }
              else if (pct >= 70) { bgClass = MASTERY_STYLE.proficient.bg; textClass = MASTERY_STYLE.proficient.text; }
              else if (pct >= 50) { bgClass = 'bg-reeAmber/10 border-reeAmber/30'; textClass = 'text-reeAmber-text'; }
              else { bgClass = 'bg-reeRed/10 border-reeRed/40'; textClass = 'text-reeRed-text'; }
            } else if (!item.data.totalTime) {
              // Attempts exist but no plausible timing rows (legacy corrupted
              // data is filtered out server-side) — don't fake "0s optimal".
              metricDisplay = '—';
              subLabel = 'No timing data yet';
              bgClass = 'bg-bg/60 border-border';
              textClass = 'text-muted';
            } else {
              metricDisplay = `${avgTime}s`;
              if (avgTime > targetLimit + 30) { bgClass = 'bg-reeRed/10 border-reeRed/40'; textClass = 'text-reeRed-text'; subLabel = 'Critical risk'; }
              else if (avgTime > targetLimit) { bgClass = 'bg-reeAmber/10 border-reeAmber/30'; textClass = 'text-reeAmber-text'; subLabel = 'Borderline'; }
              else { bgClass = 'bg-reeGreen/10 border-reeGreen/40'; textClass = 'text-reeGreen-text'; subLabel = 'Optimal speed'; }
            }
          }

          const tileActive = viewMode === 'mastery' ? masteryHasData : hasData;

          const tileBody = (
            <>
              <span className="min-w-0 flex flex-col">
                <span className={`text-sm font-medium leading-snug line-clamp-1 [overflow-wrap:anywhere] ${tileActive ? 'text-textMain' : 'text-muted'}`} title={item.name}>
                  {item.name}
                </span>
                <span className={`text-micro uppercase tracking-wider font-medium ${textClass}`}>{subLabel}</span>
                {detail && <span className="text-xs text-muted2">{detail}</span>}
              </span>
              <span className={`text-base font-semibold tabular-nums ${textClass}`}>{metricDisplay}</span>
            </>
          );
          // 44px tall at least (a touch target), two short lines.
          const tileClass = `min-h-11 px-3 py-1.5 rounded-[var(--radius-default)] border grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 transition-colors ${bgClass}`;

          return (
            <li key={item.name}>
              {onDrillTopic ? (
                <button
                  type="button"
                  onClick={() => onDrillTopic(item.name, activeTab)}
                  aria-label={`Drill ${item.name}: ${subLabel}, ${metricDisplay}${detail ? `, ${detail}` : ''}`}
                  className={`${tileClass} w-full text-left cursor-pointer hover:brightness-110`}
                >
                  {tileBody}
                </button>
              ) : (
                <div className={tileClass}>{tileBody}</div>
              )}
            </li>
          );
        })}
      </ul>
      )}
      {unanswered.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted2">No answers yet</p>
          <ul className="flex flex-wrap gap-2" aria-label={`${toDisplaySubject(activeTab)} topics with no answers`}>
            {unanswered.map(({ name }) => (
              <li key={name} className="max-w-full">
                {onDrillTopic ? (
                  <button
                    type="button"
                    onClick={() => onDrillTopic(name, activeTab)}
                    aria-label={`Drill ${name}: no answers yet`}
                    className={`${CHIP} cursor-pointer hover:bg-surface3 hover:text-textMain transition-colors`}
                  >
                    {name}
                  </button>
                ) : (
                  <span className={CHIP}>{name}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {displayedTopics.length === 0 && (
        <EmptyState compact icon={LayoutGrid} title="No topics for this subject yet" description="They appear once the syllabus for it loads." />
      )}
    </Panel>
  );
}

const NO_TOPICS = {};
// The board's pass mark, in answers right.
const PASS_MARK = GENERAL_AVERAGE;
// Mastery back to the accuracy it stands for (engine/bkt.js accuracyOf:
// guess 25%, slip 10%), so a row can say what it means in answers.
const recentAccuracy = (m) => Math.round((0.25 + 0.65 * Math.min(1, Math.max(0, m))) * 100);
// A topic with no answers. 44px on touch, like the rows above it.
const CHIP = 'inline-flex items-center min-h-8 pointer-coarse:min-h-11 px-3 py-1 rounded-full border border-border bg-surface2 text-xs text-muted2 text-left [overflow-wrap:anywhere]';

export default React.memo(HeatmapChart);
