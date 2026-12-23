// src/features/exams/HostBattleModal.jsx
//
// Host a battle: pick a format, subject and length, create the lobby, and go
// to it. The formats share their names and icons with the mock-board profiles
// (features/board-simulator/profiles.js), so a "One subject (PRC clock)"
// battle and mock board are the same thing. A custom battle can be on one
// topic, as a custom mock can; the server draws only from it, and the draw
// choice then has nothing to pick (drawModes.drawApplies, the mock's rule).
//
// The same form sets a battle night (`night`: {} for a new one, or the night to
// change): a date, a time and "Every week" on top, and a Mixed set first, since
// a weekly night on one subject would keep the class on that subject.
import TopicPicker from '../syllabus/TopicPicker';
import { isMultiTopic, pickedTopics, topicFields } from '../syllabus/topicPick';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { SYLLABUS_SUBJECTS, normalizeSubject } from '@ree/shared';
import { Button, FormField, Input, Modal, SegmentedControl, Select, Switch, cn } from '../../components/ui';
import { CalendarDays, Swords } from '../../components/ui/icons';
import { useStore } from '../../store/useStore';
import { drawApplies } from '../board-simulator/drawModes';
import { PRC_TIMES } from '../../config/examStandards';
import { useSubtopicChoices } from '../syllabus/subtopicChoices';
import DrawPicker from '../board-simulator/DrawPicker';
import { useDrawPrefs } from '../board-simulator/useDrawPrefs';
import { BATTLE_MODES, NIGHT_MODES } from './battleModes';
import { usualStart } from '@ree/shared/battleNights';
import { saveNight } from '../battle-nights/nightsApi';
import { fromFields, toFields } from '../battle-nights/nightTime';

const ORDER_OPTIONS = [
  { value: 'own', label: 'Shuffled for each player' },
  { value: 'same', label: 'Same for everyone' },
];
const ORDER_HINT = {
  own: 'Each player gets their own order of questions and choices, so nobody can call out answers.',
  same: 'Every player gets the same order, so question 5 is the same question for all: good for going over it together.',
};

/** A saved night's settings back in the form's shape. */
function fromNight({ config, timeLimitSecs }) {
  const mixed = config.mode === 'blended';
  return {
    mode: config.isPrcStandard ? (mixed ? 'blended' : 'prc') : mixed ? 'mixed' : 'custom',
    ...(mixed ? {} : { subject: config.subject }),
    count: config.count,
    timeLimitMins: Math.round(timeLimitSecs / 60),
    subtopic: config.subtopic || 'All',
    topics: config.topics,
    subtopicId: config.subtopicId || '',
    order: config.sameOrder ? 'same' : 'own',
  };
}

export default function HostBattleModal({ open, onClose, isOnline, night = null, onSaved }) {
  const navigate = useNavigate();
  const MODES = night ? NIGHT_MODES : BATTLE_MODES;
  const [when, setWhen] = useState(() => (night ? { ...toFields(night.startsAt || usualStart()), weekly: night.weekly ?? true } : null));
  const startsAt = when && fromFields(when);
  const [hostConfig, setHostConfig] = useState(() => ({
    mode: night ? 'mixed' : 'custom',
    subject: 'EE',
    count: 20,
    timeLimitMins: 30,
    subtopic: 'All',
    subtopicId: '',
    // 'own': each player's own shuffle (as battles always were); 'same': one
    // order for everyone, so question 5 is the same question for all.
    order: 'own',
    ...(night?.config ? fromNight(night) : {}),
  }));
  const mixed = hostConfig.mode === 'blended' || hostConfig.mode === 'mixed';
  const ownLength = hostConfig.mode === 'custom' || hostConfig.mode === 'mixed';
  const topics = useStore((s) => s.dynamicTOS)?.[hostConfig.subject] || [];
  // Only a custom battle is on picked topics: a PRC paper covers its subject.
  const subtopic = hostConfig.mode === 'custom' ? hostConfig.subtopic : 'All';
  const topicSet = hostConfig.mode === 'custom' && isMultiTopic(hostConfig) ? hostConfig.topics : undefined;
  const drawShown = drawApplies({ mode: mixed ? 'blended' : hostConfig.mode, subtopic, topics: topicSet });
  const subtopicChoices = useSubtopicChoices(hostConfig.subject, subtopic);
  const perQuestion = hostConfig.timeLimitMins / (hostConfig.count || 1);
  const pickedSub = subtopicChoices.find((s) => s.id === hostConfig.subtopicId) || null;
  // A second tap while the first request ran created a second lobby.
  const [creating, setCreating] = useState(false);
  const { prefs, save: savePrefs } = useDrawPrefs();
  // A saved night keeps its own way of picking, whatever this account last chose.
  const [nightDraw, setNightDraw] = useState(() => (night?.config ? { drawMode: night.config.drawMode || 'even', ownCounts: night.config.ownCounts || {} } : null));
  const draw = nightDraw || prefs;
  const saveDraw = nightDraw ? (patch) => setNightDraw({ ...nightDraw, ...patch }) : savePrefs;

  const handleDeployLobby = async () => {
    if (creating) return;
    if (!isOnline) return toast.error(night ? 'You’re offline. Setting a battle night needs a connection.' : "You're offline — hosting a battle needs a connection.");
    if (night && !startsAt) return toast.error('Pick a date and a time.');
    if (night && Date.parse(startsAt) <= Date.now()) return toast.error('Pick a time that hasn’t passed.');
    setCreating(true);
    const toastId = toast.loading(night ? 'Saving…' : 'Creating your lobby…');
    try {

      let finalTime = hostConfig.timeLimitMins;
      // PRC schedule from @ree/shared (via examStandards): Math 5h, ESAS 4h, EE 6h.
      if (hostConfig.mode === 'blended') finalTime = PRC_TIMES.BLENDED / 60;
      if (hostConfig.mode === 'prc') finalTime = (PRC_TIMES[normalizeSubject(hostConfig.subject)] || PRC_TIMES.BLENDED) / 60;

      // Send only the pool SPEC — the server samples the questions itself
      // (a client-assembled pool would require shipping answer keys).
      const finalConfig = {
        mode: mixed ? 'blended' : 'subject',
        subject: mixed ? 'Blended' : hostConfig.subject,
        count: hostConfig.mode === 'prc' || hostConfig.mode === 'blended' ? 100 : hostConfig.count,
        timeLimitMins: finalTime,
        isPrcStandard: hostConfig.mode === 'prc' || hostConfig.mode === 'blended',
        ...(drawShown
          ? { drawMode: draw.drawMode, ...(draw.drawMode === 'own' ? { ownCounts: draw.ownCounts } : {}) }
          : { subtopic, ...(topicSet ? { topics: topicSet } : {}), ...(pickedSub ? { subtopicId: pickedSub.id, subtopicName: pickedSub.name } : {}) }),
        ...(hostConfig.order === 'same' ? { sameOrder: true } : {}),
      };

      if (night) {
        await saveNight(night.id || null, { config: finalConfig, timeLimitSecs: finalTime * 60, startsAt, weekly: when.weekly });
        toast.success(night.id ? 'Battle night changed.' : 'Battle night set. Share its link with the class.', { id: toastId });
        onSaved?.();
        onClose();
        return;
      }

      const { createMultiplayerBattle } = await import('../../services/dbQueries');
      const battleId = await createMultiplayerBattle(finalConfig, finalTime * 60);

      toast.success('Lobby created.', { id: toastId });
      onClose();
      navigate(`/battle/${battleId}`);
    } catch (error) {
      // Map the raw [OFFLINE] sentinel to human copy instead of leaking it.
      const msg = error?.message === '[OFFLINE]'
        ? "You're offline — hosting a battle needs a connection."
        : (error?.message || (night ? 'Couldn’t save the battle night.' : "Couldn't create the lobby."));
      toast.error(msg, { id: toastId });
    } finally {
      setCreating(false);
    }
  };

  return (
    // Modal handles Escape, backdrop close, and max-height scrolling on small
    // screens.
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={night ? CalendarDays : Swords}
      title={!night ? 'Host a battle' : night.id ? 'Change this battle night' : 'Set a battle night'}
      eyebrow="Battles"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={creating}>Cancel</Button>
          <Button onClick={handleDeployLobby} loading={creating} disabled={creating}>{!night ? 'Create lobby' : night.id ? 'Save changes' : 'Set battle night'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {night && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Date"><Input type="date" value={when.date} onChange={(e) => setWhen({ ...when, date: e.target.value })} /></FormField>
              <FormField label="Time (Manila)"><Input type="time" value={when.time} onChange={(e) => setWhen({ ...when, time: e.target.value })} /></FormField>
            </div>
            <Switch label="Every week" hint="The same day and time each week, with one link that keeps working. To skip a week, change the date to a later one." on={when.weekly} onChange={(weekly) => setWhen({ ...when, weekly })} />
          </>
        )}
        <div className={cn('grid grid-cols-1 gap-3', night ? 'sm:grid-cols-2' : 'sm:grid-cols-3')} role="radiogroup" aria-label="Battle format">
          {MODES.map((m) => {
            const selected = hostConfig.mode === m.id;
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setHostConfig({ ...hostConfig, mode: m.id })}
                className={cn(
                  'p-4 rounded-[var(--radius-lg)] border text-left cursor-pointer interactive-card',
                  selected
                    ? 'bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] border-[color-mix(in_srgb,var(--accent)_45%,transparent)]'
                    : 'bg-surface2 border-border hover:bg-surface3 hover:border-border2'
                )}
              >
                <span className={cn('text-sm font-semibold mb-1 flex items-center gap-2', selected ? 'text-[var(--accent-text)]' : 'text-textMain')}>
                  <Icon size={16} strokeWidth={1.75} aria-hidden="true" /> {m.name}
                </span>
                <p className="text-xs text-muted2 leading-relaxed hidden sm:block">{m.description}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Subject">
            <Select
              disabled={mixed}
              value={mixed ? 'Blended' : hostConfig.subject}
              onChange={(e) => setHostConfig({ ...hostConfig, subject: e.target.value, subtopic: 'All', topics: undefined, subtopicId: '' })}
            >
              {mixed ? (
                <option value="Blended">Math, ESAS & EE blended</option>
              ) : (
                <>
                  <option value="Mathematics">Mathematics</option>
                  <option value="ESAS">ESAS</option>
                  <option value="EE">Electrical Engineering (EE)</option>
                </>
              )}
            </Select>
          </FormField>
          <FormField label="Questions">
            <Select
              disabled={!ownLength}
              value={ownLength ? hostConfig.count : 100}
              onChange={(e) => setHostConfig({ ...hostConfig, count: parseInt(e.target.value) })}
            >
              <option value="10">10 questions (quick drill)</option>
              <option value="20">20 questions (standard)</option>
              <option value="50">50 questions (extended)</option>
              <option value="100">100 questions (full mock)</option>
            </Select>
          </FormField>
        </div>

        {hostConfig.mode === 'custom' && (
          <TopicPicker
            topics={topics}
            value={pickedTopics(hostConfig)}
            count={hostConfig.count}
            onChange={(list) => setHostConfig({ ...hostConfig, ...topicFields(list, topics), subtopicId: '' })}
          />
        )}

        {hostConfig.mode === 'custom' && subtopicChoices.length > 0 && (
          <FormField label="Subtopic" hint="Only subtopics with enough tagged questions">
            <Select value={hostConfig.subtopicId} onChange={(e) => setHostConfig({ ...hostConfig, subtopicId: e.target.value })}>
              <option value="">All of {subtopic}</option>
              {subtopicChoices.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.questions})</option>)}
            </Select>
          </FormField>
        )}

        {ownLength && (
          <FormField label="Time limit" className="sm:max-w-[50%]">
            <Select
              value={hostConfig.timeLimitMins}
              onChange={(e) => setHostConfig({ ...hostConfig, timeLimitMins: parseInt(e.target.value) })}
            >
              <option value="30">30 minutes</option>
              <option value="60">60 minutes</option>
              <option value="120">2 hours</option>
              <option value="180">3 hours</option>
            </Select>
          </FormField>
        )}
        {ownLength && (
          // The board allows about 2.4 minutes a question (PRC_TIMES).
          <p className={cn('-mt-2 text-xs tabular-nums', perQuestion < 1 ? 'text-[var(--color-reeAmber-text)]' : 'text-muted2')} data-pace>
            About {perQuestion < 1 ? perQuestion.toFixed(1) : Math.round(perQuestion * 10) / 10} min a question{perQuestion < 1 ? ': tighter than the board’s pace' : ''}.
          </p>
        )}

        {/* Laid out as "How questions are picked" below it (DrawPicker). */}
        <div className="flex flex-col gap-2">
          <span className="text-label block">Question order</span>
          <SegmentedControl
            label="Question order"
            size="lg"
            value={hostConfig.order}
            onChange={(order) => setHostConfig({ ...hostConfig, order })}
            options={ORDER_OPTIONS}
          />
          <p className="text-sm text-muted2">{ORDER_HINT[hostConfig.order]}</p>
        </div>

        {drawShown && (
          <DrawPicker
            prefs={draw}
            onChange={saveDraw}
            subjects={mixed ? SYLLABUS_SUBJECTS : [normalizeSubject(hostConfig.subject)]}
          />
        )}
      </div>
    </Modal>
  );
}
