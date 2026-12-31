import { useState, useEffect } from 'react';
import { fetchPendingExplanations, restoreExplanation, updateExplanationStatus, bulkApproveExplanations } from '../../services/dbQueries';
import { Button, Card, EmptyState, Modal, SectionHeader, Skeleton } from '../../components/ui';
import { Check, CheckCircle2, TriangleAlert, X } from '../../components/ui/icons';
import LatexRenderer from '../../components/LatexRenderer';
import ReadingMarkdown from '../../components/ReadingMarkdown';
import ExplanationBody from '../quiz/ExplanationBody';
import toast from 'react-hot-toast';

const StatusBadge = ({ status }) => {
    const colors = {
        PENDING: 'bg-reeAmber/20 text-reeAmber-text border-reeAmber/30',
        APPROVED: 'bg-reeGreen/20 text-reeGreen-text border-reeGreen/30',
        REJECTED: 'bg-reeRed/20 text-reeRed-text border-reeRed/30'
    };
    return (
        <span className={`shrink-0 px-2 py-0.5 text-micro font-bold rounded-[var(--radius-sm)] border ${colors[status] || colors.PENDING}`}>
            {status}
        </span>
    );
};

export default function ExplanationReview() {
    const [questions, setQuestions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [expandedId, setExpandedId] = useState(null);
    const [processing, setProcessing] = useState(null);
    // "Accept All" batch approval (confirmation-gated, server-reconciled).
    const [showBulkConfirm, setShowBulkConfirm] = useState(false);
    const [isBulkApproving, setIsBulkApproving] = useState(false);

    // Offline, the request answers null rather than failing.
    const show = (data) => { setFailed(!data); if (data) setQuestions(data.items || []); setLoading(false); };

    // Reload (after a batch approve). The first load is the effect below,
    // which sets state only in the request's callbacks.
    const loadPending = async () => {
        setLoading(true);
        show(await fetchPendingExplanations().catch(() => null));
    };

    useEffect(() => {
        let live = true;
        fetchPendingExplanations().catch(() => null).then((data) => { if (live) show(data); });
        return () => { live = false; };
    }, []);

    // ONE batched request; the SERVER response is the source of truth — only
    // ids it actually approved leave the list, failures stay visible + toast.
    const handleBulkApprove = async () => {
        const ids = questions.map((q) => q.id);
        if (ids.length === 0) { setShowBulkConfirm(false); return; }
        setIsBulkApproving(true);
        try {
            const res = await bulkApproveExplanations(ids);
            const approvedSet = new Set(res?.approved || []);
            setQuestions((prev) => prev.filter((q) => !approvedSet.has(q.id)));
            const failedCount = (res?.failed || []).length;
            if (approvedSet.size > 0) toast.success(`${approvedSet.size} explanation${approvedSet.size === 1 ? '' : 's'} approved.`);
            if (failedCount > 0) toast.error(`${failedCount} item${failedCount === 1 ? '' : 's'} failed and stay in the queue.`);
        } catch {
            toast.error('Bulk approval failed — nothing was changed.');
        } finally {
            setIsBulkApproving(false);
            setShowBulkConfirm(false);
        }
    };

    // `toast` with one button; a rejected explanation can only come back from here.
    const offer = (q, message, label, duration) => toast((t) => (
        <span className="flex items-center gap-3">
            {message}
            <Button size="sm" variant="secondary" onClick={() => { toast.dismiss(t.id); undoReject(q); }}>{label}</Button>
        </span>
    ), { duration });

    const undoReject = async (q) => {
        try {
            await restoreExplanation(q.id, q.fixedExplanation);
            setQuestions((prev) => [q, ...prev]);
        } catch {
            offer(q, 'Couldn’t put it back.', 'Try again', Infinity);
        }
    };

    const handleAction = async (q, status) => {
        setProcessing(q.id);
        try {
            await updateExplanationStatus(q.id, status);
            setQuestions((prev) => prev.filter((x) => x.id !== q.id));
            if (status === 'APPROVED') toast.success('Explanation approved.');
            else offer(q, 'Explanation removed.', 'Undo', 8000);
        } catch {
            toast.error('Couldn’t save that. Try again.');
        }
        setProcessing(null);
    };

    const header = (actions = null) => (
        <SectionHeader
            title="Explanation review"
            description="Explanations nobody has checked yet, from the AI or imported with their questions. Learners see them already. Reject one and they stop seeing it."
            actions={actions}
        />
    );
    const refresh = <Button size="sm" variant="secondary" onClick={loadPending}>Refresh</Button>;

    if (loading) {
        // Cards in the queue's own shape, not a spinner.
        return (
            <div className="flex flex-col gap-4">
                {header()}
                <div role="status" className="flex flex-col gap-3">
                    <span className="sr-only">Loading review queue…</span>
                    {[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 rounded-[var(--radius-lg)]" />)}
                </div>
            </div>
        );
    }

    if (failed) {
        return (
            <div className="flex flex-col gap-4">
                {header(refresh)}
                <EmptyState icon={TriangleAlert} title="Couldn’t load the explanations" description="Check your connection, then refresh." />
            </div>
        );
    }

    if (questions.length === 0) {
        return (
            <div className="flex flex-col gap-4">
                {header(refresh)}
                <EmptyState icon={CheckCircle2} title="Nothing waiting for review" />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-4">
            {header(<>
                {refresh}
                <Button size="sm" tone="success" onClick={() => setShowBulkConfirm(true)} disabled={isBulkApproving}>
                    Accept all {questions.length} shown
                </Button>
            </>)}
            <p className="text-sm text-muted2 tabular-nums">{questions.length === 50 ? 'The first 50 waiting' : `${questions.length} waiting`}</p>

            {/* Accept-All confirmation — the queue pages 50 at a time, so the
                count is exactly what's shown, not the whole backlog. */}
            <Modal
                open={showBulkConfirm}
                onClose={() => !isBulkApproving && setShowBulkConfirm(false)}
                tone="amber"
                icon={CheckCircle2}
                title={`Approve all ${questions.length} shown explanation${questions.length === 1 ? '' : 's'}?`}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setShowBulkConfirm(false)} disabled={isBulkApproving}>Cancel</Button>
                        <Button tone="success" onClick={handleBulkApprove} loading={isBulkApproving} disabled={isBulkApproving || questions.length === 0}>
                            Approve {questions.length}
                        </Button>
                    </>
                }
            >
                <p className="text-sm text-muted2">
                    This marks them as checked; learners see them already. The list shows up to 50 at
                    a time, so refresh afterwards for the rest. Every approval is logged.
                </p>
            </Modal>

            {questions.map(q => (
                <Card key={q.id} className="overflow-hidden">
                    {/* A button-role row, not a <button>: it holds the question's
                        rendered LaTeX, block content a <button> can't contain.
                        It was a bare clickable div, out of reach of the keyboard. */}
                    <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={expandedId === q.id}
                        className="p-4 cursor-pointer hover:bg-surface2 transition-colors"
                        onClick={() => setExpandedId(expandedId === q.id ? null : q.id)}
                        onKeyDown={(e) => {
                            if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
                            e.preventDefault();
                            setExpandedId(expandedId === q.id ? null : q.id);
                        }}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2 mb-1 min-w-0">
                                    <span className="text-micro font-bold uppercase tracking-widest text-muted">
                                        {q.subject}
                                    </span>
                                    <span className="text-micro text-muted">•</span>
                                    <span className="text-micro text-muted">{q.subtopic}</span>
                                </div>
                                <div className="text-xs text-textMain font-medium line-clamp-2 [&_p]:!mb-0">
                                    <LatexRenderer content={q.text} />
                                </div>
                            </div>
                            <StatusBadge status={q.explanationStatus} />
                        </div>
                    </div>

                    {expandedId === q.id && (
                        <div className="border-t border-border2 p-4">
                            <div className="bg-bg rounded-[var(--radius-default)] p-3 mb-3 border border-border2">
                                <div className="text-micro font-bold uppercase tracking-widest text-muted mb-2">
                                    Question
                                </div>
                                <div className="reading text-xs text-textMain leading-relaxed">
                                    <ReadingMarkdown text={q.text} />
                                </div>
                            </div>
                            <div className="bg-surface2 rounded-[var(--radius-default)] p-3 mb-4">
                                <div className="text-micro font-bold uppercase tracking-widest text-muted mb-2">
                                    AI-Generated Explanation
                                </div>
                                <div className="text-xs text-textMain leading-relaxed">
                                    <ExplanationBody text={q.fixedExplanation} />
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    tone="success"
                                    className="flex-1"
                                    onClick={() => handleAction(q, 'APPROVED')}
                                    disabled={processing === q.id}
                                >
                                    {processing === q.id ? 'Saving…' : <><Check size={14} strokeWidth={2} aria-hidden="true" />Approve</>}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    tone="danger"
                                    className="flex-1"
                                    onClick={() => handleAction(q, 'REJECTED')}
                                    disabled={processing === q.id}
                                >
                                    <X size={14} strokeWidth={2} aria-hidden="true" />Reject
                                </Button>
                            </div>
                        </div>
                    )}
                </Card>
            ))}
        </div>
    );
}
