import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, FormField, Select, StatusPill } from '../../../components/ui';
import { BarChart3, Ellipsis, ListChecks, Lock, LockOpen, Pencil, Printer, Share2, Trash2 } from '../../../components/ui/icons';
import toast from 'react-hot-toast';
import { shareText } from '../../../utils/shareText';
import { shareMessage, topicsLine, whenLabel } from '../examMath';
import { rowChips } from '../rowFacts';
import SetTitle from '../SetTitle';
import { setLabel } from '../setLabel';
import { subjectOf, topicChoices, UNSORTED } from '../organize';

// One set in an Admin › Assigned exams card: what it is and how it went, with
// Proofread, Share, Results and Edit (and Publish, for a draft) on it. More holds
// the rest: where it sits (its section and syllabus topic), Print, Lock, Unpublish
// and Delete.
const day = (at) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export default function AdminSetRow({ exam, ctx, busy, onEdit, onProof, onResults, onStatus, onLock, onPlace, onDelete }) {
  const [more, setMore] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const published = exam.status === 'published';
  const moreId = `more-${exam.id}`;
  const section = ctx.sectionOf(exam);
  // Only a set learners can start now: the link opens nothing for a locked or closed one.
  const openNow = published && !exam.locked && (exam.availability ?? 'open') === 'open';
  const share = async () => {
    const done = await shareText({ title: 'REE.ai', text: shareMessage(exam, { practice: section.mode === 'practice' }) });
    if (done === 'copied') toast.success('Message and link copied. Paste it in your group chat.');
    if (done === 'failed') toast.error('Couldn’t copy the link. Try again.');
  };
  const chips = rowChips(exam, { practice: section.mode === 'practice' });
  const series = setLabel(exam.title).series;
  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex flex-col gap-1">
          <div data-row-line className="flex flex-wrap items-center gap-1.5">
            <StatusPill tone={published ? 'success' : 'neutral'}>{published ? 'Published' : 'Draft'}</StatusPill>
            {section.id === UNSORTED && <StatusPill tone="amber">No section</StatusPill>}
            {exam.locked && <StatusPill tone="amber">Locked</StatusPill>}
            {!exam.locked && exam.availability === 'upcoming' && <StatusPill tone="velocity">Scheduled</StatusPill>}
            {!exam.locked && exam.availability === 'closed' && <StatusPill tone="neutral">Closed</StatusPill>}
            <SetTitle title={exam.title} series={false} className="font-semibold text-textMain" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {series && <Badge tone="velocity">{series}</Badge>}
            {chips.map((c) => <Badge key={c} tone="neutral">{c}</Badge>)}
            <span className="text-sm text-muted2">{published ? `posted ${day(exam.publishedAt)}` : `saved ${day(exam.updatedAt)}`}</span>
          </div>
          {exam.topics?.length > 1 && <p className="text-sm text-muted2 break-words">Covers {topicsLine(exam.topics)}</p>}
          {(exam.opensAt || exam.closesAt) && (
            <p className="text-sm text-muted2">
              {[exam.opensAt && `Opens ${whenLabel(exam.opensAt)}`, exam.closesAt && `Closes ${whenLabel(exam.closesAt)}`].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:items-end sm:shrink-0">
          {exam.takers > 0 && (
            <p className="text-sm text-textMain sm:text-right">
              {exam.takers} {exam.takers === 1 ? 'learner' : 'learners'} took it · average {exam.average}% on the first try
            </p>
          )}
          <div className="flex flex-wrap gap-2 sm:justify-end">
          <Button size="sm" variant="secondary" onClick={() => onProof(exam)} disabled={busy}>
            <ListChecks size={14} strokeWidth={1.75} aria-hidden="true" /> Proofread
          </Button>
          {openNow && (
            <Button size="sm" variant="secondary" onClick={share} aria-label={`Share ${exam.title}`}>
              <Share2 size={14} strokeWidth={1.75} aria-hidden="true" /> Share
            </Button>
          )}
          {published && (
            <Button size="sm" variant="secondary" onClick={() => onResults(exam)} disabled={busy}>
              <BarChart3 size={14} strokeWidth={1.75} aria-hidden="true" /> Results
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => onEdit(exam)} disabled={busy}>
            <Pencil size={14} strokeWidth={1.75} aria-hidden="true" /> Edit
          </Button>
          {!published && (
            <Button size="sm" onClick={() => onStatus(exam, 'published')} loading={busy} disabled={busy}>Publish</Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => { setMore((m) => !m); setConfirmDelete(false); }} aria-expanded={more} aria-controls={moreId} aria-label={`More for ${exam.title}`}>
            <Ellipsis size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          </div>
        </div>
      </div>
      {more && (
        <div id={moreId} className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
          <FormField label="Section" className="w-full sm:w-48">
            <Select value={exam.sectionId || ''} onChange={(e) => onPlace(exam, { sectionId: e.target.value || null })} disabled={busy}>
              {!exam.sectionId && <option value="">No section</option>}
              {ctx.sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Topic" className="w-full sm:w-64">
            <Select value={exam.topicId && ctx.topicOf(exam).id ? exam.topicId : ''} onChange={(e) => onPlace(exam, { topicId: e.target.value || null })} disabled={busy}>
              {topicChoices(subjectOf(exam), ctx.syllabus).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </FormField>
          {openNow && (
            <Button as={Link} size="sm" variant="secondary" to={`/exams?tab=assigned&start=${encodeURIComponent(exam.id)}&how=print`} aria-label={`Print ${exam.title}`}>
              <Printer size={14} strokeWidth={1.75} aria-hidden="true" /> Print
            </Button>
          )}
          {published && (
            <Button size="sm" variant="secondary" onClick={() => onLock(exam, !exam.locked)} disabled={busy}>
              {exam.locked ? <LockOpen size={14} strokeWidth={1.75} aria-hidden="true" /> : <Lock size={14} strokeWidth={1.75} aria-hidden="true" />}
              {exam.locked ? 'Unlock' : 'Lock'}
            </Button>
          )}
          {published && (
            <Button size="sm" variant="secondary" onClick={() => onStatus(exam, 'draft')} disabled={busy}>Unpublish</Button>
          )}
          {confirmDelete ? (
            <>
              <Button size="sm" variant="ghost" tone="danger" onClick={() => onDelete(exam)} loading={busy} disabled={busy}>Delete for good</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)} disabled={busy}>Keep it</Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" tone="danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
              <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" /> Delete
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
