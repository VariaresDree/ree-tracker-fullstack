import { useEffect, useRef, useState } from 'react';
import { labelText, setLabel } from '../features/assigned-exams/setLabel';
import { pickedTopics, topicsLabel } from '../features/syllabus/topicPick';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useBattleSocket } from '../hooks/useBattleSocket';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { requestRematch } from '../services/dbQueries';
import { Button, Badge, StatusPill, Card, CardHeader, CardTitle, CardBody, EmptyState, IconChip, Modal, Page, PageHeader } from '../components/ui';
import { ChevronLeft, Swords, Users, Copy, Trophy, ClipboardList, Clock, RotateCcw, UserMinus, Share2 } from '../components/ui/icons';
import { formatDuration, formatTimeOfDay } from '../utils/time';
import { APP_URL, canShare as shareSheet, shareText } from '../utils/shareText';
import toast from 'react-hot-toast';
import NewBadgeCard from '../features/achievements/NewBadgeCard';
import FramedAvatar from '../features/people/FramedAvatar';
import ProfileCard from '../features/people/ProfileCard';
import LobbyClock from '../features/battle-nights/LobbyClock';
import NextNight from '../features/battle-nights/NextNight';
import { battleLabel } from '../features/exams/battleModes';
import { useBattleWait } from '../store/battleWait';

const REMATCH_NEEDS_CONNECTION = 'Rematch needs a connection. Reconnect and try again.';

// Even spread is the default, and goes unsaid.
const DRAW_LABEL = { board: 'Board’s counts', own: 'Host’s own counts' };

// A player's picture and name: a tap opens their profile card.
function PersonButton({ person, onOpen }) {
    return (
        <button type="button" aria-haspopup="dialog" onClick={() => onOpen(person)} className="group min-h-11 min-w-0 flex items-center gap-3 text-left cursor-pointer rounded-[var(--radius-default)]">
            <FramedAvatar name={person.displayName} avatar={person.avatar} frame={person.frame} className="size-14 max-sm:size-12 -m-1.5" initial="!text-sm" />
            <span className="text-sm font-bold text-textMain truncate group-hover:underline underline-offset-2">{person.displayName}</span>
        </button>
    );
}

export default function BattleLobby() {
    const { battleId } = useParams();
    // One room per battle: a rematch opens the new battle on this same route,
    // and nothing of the old one (its results, its players) may carry over.
    return <BattleRoom key={battleId} battleId={battleId} />;
}

function BattleRoom({ battleId }) {
    const navigate = useNavigate();
    const { currentUser } = useAuth();
    const isOnline = useNetworkStatus();

    const {
        connected,
        connectionFailed,
        reconnect,
        participants,
        battleStatus,
        battleConfig,
        results,
        error,
        removed,
        timing,
        rematch,
        night = null,
        nightOff = false,
        startBattle,
        removePlayer,
    } = useBattleSocket(battleId);

    // While it runs: minutes left, ticking on.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (battleStatus !== 'IN_PROGRESS') return undefined;
        const t = setInterval(() => setNow(Date.now()), 30 * 1000);
        return () => clearInterval(t);
    }, [battleStatus]);

    // Only players connected now can take part: the server drops anyone
    // disconnected when the battle starts. This player's own row follows this
    // device's socket, which knows sooner than the server's list.
    const isLive = (p) => (p.id === currentUser?.uid ? connected : p.connected !== false);
    const present = participants.filter(isLive);
    const away = participants.filter((p) => !isLive(p) && !p.finished);
    // Who's here first, then who isn't; each group in the order they joined.
    const listed = [...present, ...participants.filter((p) => !isLive(p))];
    // The player the host is about to remove (the confirm dialog).
    const [removing, setRemoving] = useState(null);
    const [opened, setOpened] = useState(null); // the player whose card is open
    // Said once the server has taken them off the list, not on the tap: a
    // refusal (the battle just started) or an older server would make it untrue.
    const removalSent = useRef(null);
    const confirmRemove = () => {
        removePlayer?.(removing.id);
        removalSent.current = removing;
        setRemoving(null);
    };
    useEffect(() => {
        const sent = removalSent.current;
        if (!sent || participants.some((p) => p.id === sent.id)) return;
        toast.success(`${sent.displayName} was removed.`);
        removalSent.current = null;
    }, [participants]);
    // A refusal to someone already in the room (a removal or start the server
    // turned down) was never shown; the full-page one is for those not let in.
    const inRoom = participants.some((p) => p.id === currentUser?.uid);
    useEffect(() => {
        if (error && inRoom) toast.error(error);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once per new message
    }, [error]);
    const canShare = shareSheet();
    const isHost = participants.some(p => p.id === currentUser?.uid && p.isHost);
    const canStart = !night && isHost && present.length >= 2 && battleStatus === 'WAITING';
    const waitingForHost = !night && !isHost && battleStatus === 'WAITING' && present.length >= 2;
    const [starting, setStarting] = useState(false);

    const copyInviteLink = async () => {
        // The link opens this room (after sign-in, when they need one); the code is for typing in.
        const text = `${night ? 'Battle night on REE.ai is starting. Join us!' : 'Join my live REE.ai Board Battle!'}\n${APP_URL}/battle/${battleId}\n\nBattle code: ${battleId}`;
        const done = await shareText({ title: 'REE.ai battle', text });
        if (done === 'copied') toast.success('Invite copied. Send it to your opponents.');
        if (done === 'failed') toast.error(`Couldn’t copy. The code is ${battleId}.`);
    };

    // "Battle started!" used to show before the server agreed; the status
    // change (battle-started) now moves the screen on.
    const handleStartBattle = () => {
        setStarting(true);
        startBattle();
    };
    // A start the server didn't take (it lost the connection, or someone left)
    // used to spin for good.
    useEffect(() => {
        if (!starting || battleStatus !== 'WAITING') return undefined;
        const t = setTimeout(() => {
            setStarting(false);
            toast.error("The battle didn't start. Check everyone is connected, then try again.");
        }, 10000);
        return () => clearTimeout(t);
    }, [starting, battleStatus]);

    const handleEnterChamber = () => {
        navigate(`/simulator?battleId=${battleId}`);
    };

    // The battle starts while you wait here: straight into the exam, since its
    // clock is already running. Only on seeing it start: someone who comes back
    // to a running battle's room came for the room, and has the button.
    const lastStatus = useRef(battleStatus);
    useEffect(() => {
        const was = lastStatus.current;
        lastStatus.current = battleStatus;
        if (was === 'WAITING' && battleStatus === 'IN_PROGRESS') navigate(`/simulator?battleId=${battleId}`);
    }, [battleStatus, battleId, navigate]);

    // This player's own row: once they've submitted there is no exam room to
    // go back to, only the time the results are due.
    const me = participants.find(p => p.id === currentUser?.uid);
    const iFinished = !!me?.finished;
    const minsLeft = timing ? Math.ceil((timing.endsAt - now) / 60000) : null;
    const myResult = results?.find(r => r.id === currentUser?.uid);
    // The places are on screen: no other screen needs to say they're ready.
    useEffect(() => { if (results) useBattleWait.getState().endWait(battleId); }, [results, battleId]);

    // Rematch: the same settings in a new lobby. A battle has one; when
    // someone else started it, the room offers to join theirs instead. One
    // that has already started (or finished) is no longer offered.
    const rematchOpen = !rematch || rematch.status === 'WAITING';
    const rematchByOther = !!(rematch?.status === 'WAITING' && rematch.by?.userId && rematch.by.userId !== currentUser?.uid);
    const canRematch = !!(results && myResult) && rematchOpen && !rematchByOther;
    const [rematching, setRematching] = useState(false);
    // Joining one someone else started asks the server too: it hands back
    // that lobby, or says it has started without you (409) rather than
    // sending you to a room that takes no one new.
    const handleRematch = async () => {
        if (!isOnline) return toast.error(REMATCH_NEEDS_CONNECTION);
        setRematching(true);
        try {
            const res = await requestRematch(battleId);
            navigate(`/battle/${res.battleId}`);
        } catch (err) {
            toast.error(err?.message === '[OFFLINE]' ? REMATCH_NEEDS_CONNECTION : (err?.message || "Couldn't start a rematch."));
            setRematching(false);
        }
    };

    // Too few came: the lobby is gone, so nothing about the connection matters now.
    if (nightOff) {
        return (
            <Page width="reading">
                <Button variant="ghost" size="sm" className="self-start text-muted hover:text-textMain" onClick={() => navigate('/exams?tab=battles')}>
                    <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Back to Exams
                </Button>
                <EmptyState
                    titleAs="h1"
                    icon={Swords}
                    title="Called off tonight"
                    description="Fewer than three players came. Two of you can still play: host an ordinary battle and send the code."
                    action={<Button onClick={() => navigate('/exams?tab=battles')}>Host a battle</Button>}
                />
                {night?.id && <NextNight nightId={night.id} />}
            </Page>
        );
    }

    // Can't reach the battle server (offline, or no connect within the timeout):
    // show a clear, actionable state instead of an endless "Connecting…" spinner.
    if (!connected && !results && (!isOnline || connectionFailed)) {
        return (
            <Page width="reading">
                <Button variant="ghost" size="sm" className="self-start text-muted hover:text-textMain" onClick={() => navigate('/exams?tab=battles')}>
                    <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Back to Exams
                </Button>
                <EmptyState
                    titleAs="h1"
                    icon={Swords}
                    title={isOnline ? "Can't reach the battle server" : "You're offline"}
                    description={isOnline
                        ? 'The live battle server is unreachable right now. Check your connection and try again.'
                        : 'Live battles need an internet connection. Reconnect, then retry.'}
                    action={<Button onClick={reconnect}>Reconnect</Button>}
                />
            </Page>
        );
    }

    // The server refused us (the battle already started, is full, or is gone)
    // and we're not a player in it: say so instead of "Waiting for players".
    const amIn = participants.some(p => p.id === currentUser?.uid);
    if (error && !amIn && !results) {
        return (
            <Page width="reading">
                <Button variant="ghost" size="sm" className="self-start text-muted hover:text-textMain" onClick={() => navigate('/exams?tab=battles')}>
                    <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Back to Exams
                </Button>
                <EmptyState
                    titleAs="h1"
                    icon={Swords}
                    title={removed ? 'You were removed from this battle' : 'You can’t join this battle'}
                    description={removed ? 'The host removed you from the lobby. You can host your own battle or join another.' : error}
                    action={<Button onClick={() => navigate('/exams?tab=battles')}>Host or join another</Button>}
                />
            </Page>
        );
    }

    // Still handshaking while online — brief, bounded by the 10s socket timeout.
    if (!connected && !results) {
        return (
            <Page width="reading">
                <div className="flex flex-col items-center justify-center h-[60vh] gap-4 text-[var(--accent-danger)]">
                    <span className="telemetry-spinner !w-8 !h-8 border-t-transparent"></span>
                    <span className="text-muted2 font-mono uppercase tracking-widest text-xs">Connecting to the lobby…</span>
                </div>
            </Page>
        );
    }

    return (
        <Page width="reading">
            <Button variant="ghost" size="sm" className="self-start -mb-2 text-muted hover:text-textMain" onClick={() => navigate('/exams?tab=battles')}>
                <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Back to Exams
            </Button>

            <PageHeader
                title="Battle room"
                subtitle={results && battleConfig?.config ? [battleLabel(battleConfig.config), battleConfig.questionCount && `${battleConfig.questionCount} questions`, battleConfig.timeLimitSecs && `${Math.round(battleConfig.timeLimitSecs / 60)} min`].filter(Boolean).join(' · ') : undefined}
                meta={(
                    <span aria-live="polite">
                        <StatusPill tone={connected ? 'success' : 'danger'}>
                            {connected ? 'Connected' : 'Reconnecting…'}
                        </StatusPill>
                    </span>
                )}
            />

            {/* Once it is over, the scores are the page: the code takes no one in any more, and the
                players were listed twice, their scores below the fold. */}
            {!results && (
                <>
                <Card elevated grain padding="lg" className="relative overflow-hidden animate-in slide-in-from-bottom-2"
                    style={{ borderColor: 'color-mix(in srgb, var(--accent-danger) 30%, transparent)' }}
                >
                    <div
                        className="absolute top-0 right-0 w-64 h-64 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none"
                        style={{ background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)' }}
                    ></div>
                    <div className="relative z-10 text-center flex flex-col items-center">
                        {night?.startsAt && battleStatus === 'WAITING'
                            ? <LobbyClock night={night} players={present.length} />
                            : <IconChip icon={Swords} tone="danger" size="lg" round />}

                        <div className="mt-4 mb-2 max-w-full">
                            <span className="text-eyebrow block mb-2">Battle code</span>
                            <span
                                className="text-4xl font-bold font-mono tracking-[0.2em] px-6 py-2 rounded-[var(--radius-default)] select-all inline-block border max-w-full [overflow-wrap:anywhere]"
                                style={{
                                    color: 'var(--accent-danger)',
                                    background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)',
                                    borderColor: 'color-mix(in srgb, var(--accent-danger) 30%, transparent)',
                                }}
                            >
                                {battleId}
                            </span>
                        </div>

                        {battleConfig && (
                            <div className="flex flex-wrap justify-center gap-2 mt-6">
                                {battleConfig.config?.mode === 'assigned' && battleConfig.config.title && (
                                    <Badge tone="neutral" className="max-w-full !h-auto min-h-6 py-0.5 whitespace-normal text-left">
                                        <span className="line-clamp-2 break-words">Assigned: {labelText(setLabel(battleConfig.config.title))}</span>
                                    </Badge>
                                )}
                                <Badge tone="signal">
                                    Subject: {battleConfig.config?.mode === 'blended' ? battleLabel(battleConfig.config) : battleConfig.config?.subject}
                                </Badge>
                                {(battleConfig.config?.subtopicName || pickedTopics(battleConfig.config).length > 0) && (
                                    <Badge tone="neutral">{pickedTopics(battleConfig.config).length > 1 ? 'Topics' : 'Topic'}: {battleConfig.config.subtopicName || topicsLabel(pickedTopics(battleConfig.config), 3)}</Badge>
                                )}
                                <Badge tone="neutral">Questions: {battleConfig.questionCount || '?'}</Badge>
                                {battleConfig.config?.sameOrder && <Badge tone="neutral">Same order for everyone</Badge>}
                                {DRAW_LABEL[battleConfig.config?.drawMode] && <Badge tone="neutral">{DRAW_LABEL[battleConfig.config.drawMode]}</Badge>}
                                <Badge tone="velocity">Time: {Math.round((battleConfig.timeLimitSecs || 0) / 60)} min</Badge>
                            </div>
                        )}
                    </div>
                </Card>

                {/* Players */}
                <Card elevated>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Users size={16} strokeWidth={1.75} aria-hidden="true" className="text-[var(--accent-signal)]" /> Players
                        </CardTitle>
                        <StatusPill tone={away.length ? 'amber' : 'success'}>
                            {away.length ? `${present.length} of ${present.length + away.length} online` : `${present.length} online`}
                        </StatusPill>
                    </CardHeader>
                    <CardBody className="flex flex-col gap-2">
                        {participants.length === 0 ? (
                            <EmptyState
                                compact
                                icon={Users}
                                title="Waiting for players"
                                description="Share your battle code so other reviewers can join."
                            />
                        ) : (
                            listed.map((p) => (
                                <div key={p.id} className={`flex items-center justify-between gap-3 p-4 rounded-[var(--radius-default)] border transition-[background-color,border-color,opacity] ${
                                    p.id === currentUser?.uid
                                        ? 'bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] border-[color-mix(in_srgb,var(--accent)_30%,transparent)]'
                                        : isLive(p) ? 'bg-surface2 border-border2' : 'bg-surface2/50 border-border2'
                                }`}>
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isLive(p) ? 'animate-pulse' : ''}`} style={{ background: isLive(p) ? 'var(--accent-success)' : 'var(--text-muted)' }} aria-hidden="true"></span>
                                        {/* The tags sit under the name on a phone: beside it they left it no room. */}
                                        <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-3">
                                            <PersonButton person={p} onOpen={setOpened} />
                                            <div className="flex gap-1.5 max-sm:pl-12 max-sm:empty:hidden">
                                                {p.isHost && <Badge tone="neutral" className="uppercase shrink-0">Host</Badge>}
                                                {p.id === currentUser?.uid && <Badge tone="velocity" className="uppercase shrink-0">You</Badge>}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                        {p.finished ? (
                                            <StatusPill tone="success">Finished ({p.score}/{p.total})</StatusPill>
                                        ) : battleStatus === 'IN_PROGRESS' ? (
                                            <span className="text-xs font-mono text-muted tabular-nums">{p.itemsAnswered} answered</span>
                                        ) : (
                                            <span className="text-xs text-muted font-mono">{isLive(p) ? 'Ready' : p.id === currentUser?.uid ? 'Reconnecting…' : 'Not connected'}</span>
                                        )}
                                        {isHost && battleStatus === 'WAITING' && p.id !== currentUser?.uid && (
                                            <Button size="sm" variant="ghost" tone="danger" aria-label={`Remove ${p.displayName}`} onClick={() => setRemoving(p)}>
                                                <UserMinus size={16} strokeWidth={1.75} aria-hidden="true" />
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                        {/* Open-seat placeholder: the lobby has no player cap, so this
                            signals "room for at least one more" rather than a fake N/M
                            count. Only while genuinely still recruiting — hidden once
                            the battle has actually started, where a lone player is a
                            real 1-player match rather than a still-forming lobby. */}
                        {participants.length === 1 && battleStatus === 'WAITING' && (
                            <div className="flex items-center justify-between gap-3 p-4 rounded-[var(--radius-default)] border border-dashed border-border2 bg-surface2/20">
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-dashed border-muted2 animate-pulse"></span>
                                    <span className="text-sm font-medium text-muted2">Open seat — send them the code</span>
                                </div>
                                <Button size="sm" variant="ghost" onClick={copyInviteLink} className="shrink-0">
                                    <Copy size={14} strokeWidth={1.75} aria-hidden="true" /> Copy code
                                </Button>
                            </div>
                        )}
                    </CardBody>
                </Card>
                </>
            )}

            {/* Final scores */}
            {results && (
                <Card elevated className="animate-in fade-in slide-in-from-bottom-2"
                    style={{ borderColor: 'color-mix(in srgb, var(--accent-success) 30%, transparent)' }}
                >
                    <CardHeader>
                        <div className="min-w-0">
                            <CardTitle className="flex items-center gap-2">
                                <Trophy size={18} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--color-reeAmber-text)' }} /> Final scores
                            </CardTitle>
                            <p className="text-xs text-muted2 mt-1">
                                Results are recorded. Progress can take a minute to catch up after a multiplayer exam.
                            </p>
                        </div>
                    </CardHeader>
                    <CardBody>
                        <div className="flex flex-col gap-3">
                            {results.map((r, idx) => (
                                <div key={r.id} className={`flex items-center justify-between gap-2 sm:gap-3 p-3 sm:p-4 rounded-[var(--radius-default)] border ${
                                    idx === 0 ? '' : 'bg-surface2 border-border2'
                                }`}
                                    style={idx === 0 ? {
                                        background: 'color-mix(in srgb, var(--color-reeAmber) 10%, transparent)',
                                        borderColor: 'color-mix(in srgb, var(--color-reeAmber) 30%, transparent)',
                                    } : undefined}
                                >
                                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                                        <span
                                            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border tabular-nums shrink-0"
                                            style={idx === 0 ? {
                                                color: 'var(--color-reeAmber-text)',
                                                background: 'color-mix(in srgb, var(--color-reeAmber) 20%, transparent)',
                                                borderColor: 'var(--color-reeAmber)',
                                            } : { color: 'var(--text-muted)', borderColor: 'var(--border-light)' }}
                                        >{idx + 1}</span>
                                        <div className="min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-3">
                                            <PersonButton person={r} onOpen={setOpened} />
                                            {(r.id === currentUser?.uid || r.late) && (
                                                <span className="max-sm:pl-12 flex flex-wrap gap-1.5">
                                                    {r.id === currentUser?.uid && <Badge tone="velocity" className="uppercase">You</Badge>}
                                                    {r.late && <Badge tone="neutral">Joined late</Badge>}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--accent-success)' }}>{r.score}/{r.total ?? battleConfig?.questionCount ?? r.itemsAnswered}</div>
                                        <div className="text-micro text-muted font-mono tabular-nums">
                                            {formatDuration(r.timeTakenSecs)}
                                            {r.elo && Number.isFinite(r.elo.delta) && <><span className="max-sm:hidden"> · </span><span className="max-sm:block">{r.late ? 'not rated' : `rating ${r.elo.delta >= 0 ? '+' : '−'}${Math.abs(Math.round(r.elo.delta))}`}</span></>}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                        {/* Always there, so a rematch started while you look is announced. */}
                        <div aria-live="polite">
                            {rematchByOther && (
                                <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[var(--radius-default)] border"
                                    style={{
                                        background: 'color-mix(in srgb, var(--accent-danger) 8%, transparent)',
                                        borderColor: 'color-mix(in srgb, var(--accent-danger) 30%, transparent)',
                                    }}
                                >
                                    <p className="text-sm text-textMain flex items-center gap-2 min-w-0">
                                        <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" style={{ color: 'var(--accent-danger)' }} />
                                        <span><span className="font-semibold">{rematch.by.displayName}</span> started a rematch</span>
                                    </p>
                                    <Button tone="danger" size="sm" className="shrink-0" aria-label="Join the rematch" loading={rematching} disabled={rematching} onClick={handleRematch}>
                                        Join
                                    </Button>
                                </div>
                            )}
                        </div>
                    </CardBody>
                </Card>
            )}

            {/* Actions. Side by side they share the row; stacked on a phone, flex-1
                would set their height to 0 and squash them. */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
                {battleStatus === 'WAITING' && (
                    <Button variant="secondary" className="sm:flex-1" onClick={copyInviteLink}>
                        {canShare
                            ? <><Share2 size={16} strokeWidth={1.75} aria-hidden="true" /> Invite players</>
                            : <><Copy size={16} strokeWidth={1.75} aria-hidden="true" /> Copy invite</>}
                    </Button>
                )}

                {canStart && (
                    <Button tone="success" className="sm:flex-1" onClick={handleStartBattle} loading={starting} disabled={starting}>
                        Start battle ({present.length} players)
                    </Button>
                )}

                {/* Who a start would leave out, before it does. */}
                {isHost && !night && battleStatus === 'WAITING' && away.length > 0 && (
                    <p aria-live="polite" className="w-full text-xs text-muted2 text-center sm:order-last">
                        {away.length === 1 ? `${away[0].displayName} isn’t connected` : `${away.length} players aren’t connected`} and will be left out if you start now. Give them a moment to come back.
                    </p>
                )}

                {!night && battleStatus === 'WAITING' && present.length < 2 && (
                    <span aria-live="polite" className="sm:flex-1 flex items-center justify-center">
                        <StatusPill tone="amber" dot>Waiting for another player to join</StatusPill>
                    </span>
                )}

                {waitingForHost && (
                    <span aria-live="polite" className="sm:flex-1 flex items-center justify-center">
                        <StatusPill tone="neutral" dot>Waiting for the host to start</StatusPill>
                    </span>
                )}

                {/* Only enter the exam room once the battle has actually STARTED.
                    Entering during WAITING dropped a non-host into the simulator
                    before `battle-started` fired (host still assembling the lobby). */}
                {battleStatus === 'IN_PROGRESS' && !iFinished && (minsLeft == null || minsLeft > 0) && (
                    <Button tone="danger" className="sm:flex-1" onClick={handleEnterChamber}>
                        Enter exam room{minsLeft != null && ` · ${minsLeft} min left`}
                    </Button>
                )}

                {battleStatus === 'IN_PROGRESS' && (iFinished || (minsLeft != null && minsLeft <= 0)) && (
                    <span aria-live="polite" className="sm:flex-1 flex flex-col items-center justify-center gap-1 text-center">
                        <StatusPill tone="success" dot>{iFinished ? 'Your answers are in' : 'Time is up'}</StatusPill>
                        {timing && (
                            <span className="text-xs text-muted2 inline-flex items-center gap-1">
                                <Clock size={12} strokeWidth={1.75} aria-hidden="true" />
                                Results by {formatTimeOfDay(timing.closesAt)}, even if someone has left
                            </span>
                        )}
                    </span>
                )}

                {results && myResult && (
                    <Button as={Link} to={`/exams/sittings/${encodeURIComponent(`${battleId}:${currentUser.uid}`)}`} className="sm:flex-1">
                        <ClipboardList size={16} strokeWidth={1.75} aria-hidden="true" /> Review your answers
                    </Button>
                )}

                {canRematch && (
                    <Button tone="danger" variant="outline" className="sm:flex-1" onClick={handleRematch} loading={rematching} disabled={rematching}>
                        <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" /> Rematch
                    </Button>
                )}

                {battleStatus === 'COMPLETED' && !results && (
                    <span className="sm:flex-1 flex items-center justify-center">
                        <StatusPill tone="success">Battle complete</StatusPill>
                    </span>
                )}
            </div>

            {results && myResult && <NewBadgeCard />}
            {results && night?.id && <NextNight nightId={night.id} />}
            {opened && <ProfileCard uid={opened.id} name={opened.displayName} avatar={opened.avatar} frame={opened.frame} onClose={() => setOpened(null)} />}
            <Modal
                open={!!removing}
                onClose={() => setRemoving(null)}
                title={removing ? `Remove ${removing.displayName}?` : 'Remove player?'}
                icon={UserMinus}
                tone="danger"
                size="sm"
                footer={
                    <>
                        <Button variant="secondary" size="sm" onClick={() => setRemoving(null)}>Cancel</Button>
                        <Button variant="danger" size="sm" onClick={confirmRemove}>Remove</Button>
                    </>
                }
            >
                <p className="text-sm text-muted2 leading-relaxed">
                    They leave the lobby and can’t rejoin this battle with the code. You can invite them to a new one later.
                </p>
            </Modal>
        </Page>
    );
}
