import { describe, it, expect } from 'vitest';

// Contract test for @ree/shared, from the SERVER side.
//
// The twin of ree-tracker/src/test/sharedContract.test.js. Both files assert the
// same facts about the same module, reached through different resolution paths:
// the client via Vite's pre-bundle of a linked CommonJS workspace package, the
// server via a plain require(). If the two packages ever stop seeing the same
// implementation — a stale copy reintroduced, a broken symlink, a bundler
// regression — one of them goes red.
//
// This is the check that did not exist when the verdict thresholds drifted:
// examRoutes stored CONDITIONAL PASS at >= 50 while the client rendered FAILED
// below 60, and every score in [50, 60) showed one result on the results screen
// and a different one in exam history. Two separate test files per util pair
// could both pass while the implementations disagreed.
const shared = require('@ree/shared');

const {
    deriveVerdict,
    isPassingVerdict,
    GENERAL_AVERAGE,
    SUBJECT_FLOOR,
    normalizeSubject,
    toDisplaySubject,
    getSubjectFilter,
    DEFAULT_SYLLABUS_WEIGHTS,
    weightedAverage,
    todayManila,
    manilaDateOf,
    withMathDelimiters,
    stripChoicePrefix,
    sanitizeQuestionShape,
    WEAK_TOPIC_ACCURACY,
    TIME_SINK_MS,
    TELEMETRY_BATCH_MAX,
    PRC_EXAM_FORMAT,
    prcSectionSeconds,
    gradeBoardExam,
    createBoardGrader,
    apportionItems,
    MASTERY_BANDS,
    masteryBand,
    storableTimeMs,
    fallbackDisplayName,
    effectiveStreak,
    longestStreak,
    currentRun,
    dayBefore,
    lastStudyDay,
    nextManilaMidnight,
    DISPLAY_NAME_MAX,
    clampDisplayName,
    dayAfter,
    isIsoDay,
    OUTSIDE_SCORE_SUBJECTS,
    OUTSIDE_SCORE_LIMITS,
    normalizeOutsideSubject,
    outsideScoreErrors,
    outsideScorePercent,
    outsideScoreSummary,
    retestDelta,
    AUTO_DRILL_ANSWERS,
    AUTO_DRILL_MIN_ANSWERS,
    SYLLABUS_SUBJECTS,
    SYLLABUS_NOTE_MAX,
    isAutoDrilled,
    isTopicDrilled,
    isTopicCovered,
    syllabusCoverage,
    syllabusProgressErrors,
} = shared;

describe('@ree/shared resolves from the server', () => {
    it('exports live functions, not undefined', () => {
        expect(typeof deriveVerdict).toBe('function');
        expect(typeof normalizeSubject).toBe('function');
        expect(typeof todayManila).toBe('function');
        expect(typeof withMathDelimiters).toBe('function');
    });
});

describe('verdict — the PRC rule', () => {
    it('needs BOTH the general average and every rated subject above the floor', () => {
        expect(GENERAL_AVERAGE).toBe(70);
        expect(SUBJECT_FLOOR).toBe(50);
        expect(deriveVerdict(72, { Mathematics: 65, ESAS: 80, EE: 80 })).toBe('PASSED');
    });

    it('is CONDITIONAL PASS when the average is met but a subject falls through the floor', () => {
        expect(deriveVerdict(72, { Mathematics: 45, ESAS: 80, EE: 80 })).toBe('CONDITIONAL PASS');
    });

    it('is FAILED below the general average', () => {
        expect(deriveVerdict(69, { Mathematics: 90, ESAS: 90, EE: 60 })).toBe('FAILED');
    });

    it('resolves the 55% case that used to disagree between screens', () => {
        expect(deriveVerdict(55, { Mathematics: 55, ESAS: 55, EE: 55 })).toBe('FAILED');
    });

    it('does not rate a subject the exam never asked about', () => {
        expect(deriveVerdict(75, { Mathematics: 75, ESAS: null, EE: undefined })).toBe('PASSED');
    });

    it('treats both PASSED and CONDITIONAL PASS as passing for KPIs', () => {
        expect(isPassingVerdict('PASSED')).toBe(true);
        expect(isPassingVerdict('CONDITIONAL PASS')).toBe(true);
        expect(isPassingVerdict('FAILED')).toBe(false);
    });
});

describe('subject naming', () => {
    it('canonicalises every stored spelling to one form', () => {
        for (const v of ['Math', 'Mathematics', 'mathematics']) {
            expect(normalizeSubject(v)).toBe('Mathematics');
        }
        expect(normalizeSubject('Engineering Sciences and Allied Subjects')).toBe('ESAS');
        expect(normalizeSubject('Electrical Engineering')).toBe('EE');
    });

    it('keeps display shortening a separate, named step', () => {
        expect(toDisplaySubject('Mathematics')).toBe('Math');
        expect(normalizeSubject(toDisplaySubject('Mathematics'))).toBe('Mathematics');
    });

    it('builds a Prisma filter covering every stored spelling', () => {
        expect(getSubjectFilter('Mathematics')).toEqual({ in: ['Math', 'Mathematics'] });
        expect(getSubjectFilter('EE')).toEqual({
            in: ['EE', 'Electrical Engineering', 'Electrical Engineering Professional Subjects'],
        });
        expect(getSubjectFilter('All')).toBeUndefined();
        expect(getSubjectFilter('')).toBeUndefined();
    });
});

describe('syllabus weights', () => {
    it('holds the PRC blend and sums to 1', () => {
        expect(DEFAULT_SYLLABUS_WEIGHTS).toEqual({ Mathematics: 0.25, ESAS: 0.30, EE: 0.45 });
        const sum = Object.values(DEFAULT_SYLLABUS_WEIGHTS).reduce((a, b) => a + b, 0);
        expect(sum).toBeCloseTo(1, 10);
    });

    it('renormalises when a subject is absent instead of scoring it zero', () => {
        expect(weightedAverage({ Mathematics: 80 })).toBe(80);
    });
});

describe('Manila day bucketing', () => {
    it('produces an ISO-shaped date', () => {
        expect(todayManila()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('buckets a UTC instant onto the Manila calendar day', () => {
        expect(manilaDateOf(new Date('2026-08-08T17:00:00Z'))).toBe('2026-08-09');
    });
});

describe('text normalisation', () => {
    it('wraps bare LaTeX but leaves prose and existing delimiters alone', () => {
        expect(withMathDelimiters('P_{out}')).toBe('$P_{out}$');
        expect(withMathDelimiters('$V = IR$')).toBe('$V = IR$');
        expect(withMathDelimiters('twelve volts')).toBe('twelve volts');
    });

    it('strips a single baked-in choice label without emptying the value', () => {
        expect(stripChoicePrefix('A. 10 ohms')).toBe('10 ohms');
        expect(stripChoicePrefix('A - B path')).toBe('A - B path');
    });

    it('has the null guard this side used to be missing', () => {
        // sanitizeQuestionShape runs as a Zod .transform(), i.e. inside
        // validate() and outside any route try/catch — a throw there became an
        // opaque 500 instead of a 400.
        expect(() => sanitizeQuestionShape(null)).not.toThrow();
        expect(sanitizeQuestionShape(null)).toBeNull();
    });
});

describe('thresholds', () => {
    it('names the constants that used to be bare literals', () => {
        expect(WEAK_TOPIC_ACCURACY).toBe(0.6);
        expect(TIME_SINK_MS).toBe(180_000);
        expect(TELEMETRY_BATCH_MAX).toBe(500);
    });

    it('the telemetry schema rejects exactly what the client will never send', () => {
        // The client chunks its queue at TELEMETRY_BATCH_MAX. It used to send
        // the WHOLE queue (cap 5000), so any queue over 500 drew a 400 that was
        // classified permanent and dead-lettered every queued attempt.
        const { telemetryBulkSchema } = require('../src/schemas/telemetrySchemas');
        const attempt = { questionId: 'q1', isCorrect: true };
        const at = (n) => ({ sessionId: 's', mode: 'ACTIVE_REVIEW', attempts: Array.from({ length: n }, () => attempt) });
        expect(telemetryBulkSchema.safeParse(at(TELEMETRY_BATCH_MAX)).success).toBe(true);
        expect(telemetryBulkSchema.safeParse(at(TELEMETRY_BATCH_MAX + 1)).success).toBe(false);
    });

    it('clamps storage timing to something int4 can hold', () => {
        expect(storableTimeMs(5e9)).toBe(3_600_000);
        expect(storableTimeMs(1e21)).toBe(3_600_000);
    });
});

describe('PRC board exam (format + grading)', () => {
    it('holds the PRC REE format: 100 items per subject, Math 5h / ESAS 4h / EE 6h', () => {
        expect(PRC_EXAM_FORMAT).toEqual({
            Mathematics: { items: 100, minutes: 300 },
            ESAS: { items: 100, minutes: 240 },
            EE: { items: 100, minutes: 360 },
        });
        expect(prcSectionSeconds('Math')).toBe(5 * 3600);
        expect(prcSectionSeconds('Electrical Engineering')).toBe(6 * 3600);
        expect(prcSectionSeconds('nonsense')).toBeNull();
    });

    it('grades on the WEIGHTED general average, not the raw percentage', () => {
        // Raw mean of 90/60/64 is 71.3 (would pass); weighted by 25/30/45 it is
        // 69.3 — the PRC general weighted average, which fails.
        const { generalAverage, verdict } = gradeBoardExam({ Mathematics: 90, ESAS: 60, EE: 64 });
        expect(generalAverage).toBe(69.3);
        expect(verdict).toBe('FAILED');
    });

    it('applies the 50% subject floor on top of the weighted average', () => {
        const { generalAverage, verdict } = gradeBoardExam({ Mathematics: 40, ESAS: 80, EE: 80 });
        expect(generalAverage).toBe(70);
        expect(verdict).toBe('CONDITIONAL PASS');
    });

    it('leaves subjects the exam never asked about unrated', () => {
        expect(gradeBoardExam({ Math: 75, ESAS: null, EE: undefined })).toEqual({ generalAverage: 75, verdict: 'PASSED' });
    });

    it('an exam with no rated subject is a 0, not NaN', () => {
        expect(gradeBoardExam({})).toEqual({ generalAverage: 0, verdict: 'FAILED' });
    });
});

describe('focus time cap', () => {
    // A paper exam timed on the focus timer is logged as one focus block, so
    // the cap is the longest PRC section, from the one PRC format.
    it('is the longest PRC section (EE, 6 hours)', () => {
        const { FOCUS_MAX_MINUTES } = shared;
        expect(FOCUS_MAX_MINUTES).toBe(Math.max(...Object.values(PRC_EXAM_FORMAT).map((f) => f.minutes)));
        expect(FOCUS_MAX_MINUTES).toBe(360);
    });
});

describe('apportionItems', () => {
    it('splits a full blend exactly 25/30/45', () => {
        expect(apportionItems(100)).toEqual({ Mathematics: 25, ESAS: 30, EE: 45 });
    });

    it('always sums to the requested total (10 used to become 11)', () => {
        for (const n of [1, 7, 10, 20, 33, 50, 99]) {
            const out = apportionItems(n);
            expect(Object.values(out).reduce((a, b) => a + b, 0)).toBe(n);
        }
        // 2.5 / 3.0 / 4.5 — the two .5 remainders tie; the heavier EE wins it.
        expect(apportionItems(10)).toEqual({ Mathematics: 2, ESAS: 3, EE: 5 });
    });
});

describe('mastery bands', () => {
    it('holds the BKT mastery bands: Mastered 85 / Proficient 65 / Developing 45 / Novice', () => {
        expect(MASTERY_BANDS.map((b) => [b.key, b.min])).toEqual([
            ['mastered', 0.85], ['proficient', 0.65], ['developing', 0.45], ['novice', 0],
        ]);
    });

    it('bands a P(mastery) on the 0-1 scale, inclusive at each threshold', () => {
        expect(masteryBand(0.85).key).toBe('mastered');
        expect(masteryBand(0.8499).key).toBe('proficient');
        expect(masteryBand(0.45).key).toBe('developing');
        expect(masteryBand(0.1).key).toBe('novice');
        expect(masteryBand(null)).toBeNull();
    });
});

describe('createBoardGrader', () => {
    it('agrees with gradeBoardExam on every canonical input', () => {
        const fast = createBoardGrader();
        let seed = 1;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (let i = 0; i < 5000; i++) {
            const scores = {};
            for (const s of ['Mathematics', 'ESAS', 'EE']) {
                const r = rnd();
                scores[s] = r < 0.1 ? null : Math.round(rnd() * 100);
            }
            expect(fast(scores)).toEqual(gradeBoardExam(scores));
        }
    });
});

describe('fallbackDisplayName', () => {
    it('names an account with no name of its own Reviewer-xxxxxx', () => {
        expect(fallbackDisplayName('k3Jd8sP2abc')).toBe('Reviewer-k3Jd8s');
        expect(fallbackDisplayName('')).toBe('Reviewer');
        expect(fallbackDisplayName(undefined)).toBe('Reviewer');
    });
});

describe('effectiveStreak — the streak as it stands today', () => {
    const TODAY = '2026-10-08';

    it('keeps a streak whose last study day is today or yesterday', () => {
        expect(effectiveStreak(3, '2026-10-08', TODAY)).toBe(3);
        // Yesterday counts: the streak is still alive until today ends unanswered.
        expect(effectiveStreak(3, '2026-10-07', TODAY)).toBe(3);
    });

    it('reads 0 once a whole Manila day has passed with no answers', () => {
        // The live report: last answers 2026-10-05, viewed 2026-10-08.
        expect(effectiveStreak(3, '2026-10-05', TODAY)).toBe(0);
        expect(effectiveStreak(12, '2026-10-06', TODAY)).toBe(0);
    });

    it('steps back across month and year boundaries', () => {
        expect(dayBefore('2026-03-01')).toBe('2026-02-28');
        expect(dayBefore('2028-03-01')).toBe('2028-02-29');
        expect(dayBefore('2027-01-01')).toBe('2026-12-31');
        expect(effectiveStreak(4, '2026-12-31', '2027-01-01')).toBe(4);
        expect(effectiveStreak(4, '2026-12-30', '2027-01-01')).toBe(0);
    });

    it('never vouches for a streak without evidence of a study day', () => {
        expect(effectiveStreak(5, null, TODAY)).toBe(0);
        expect(effectiveStreak(5, undefined, TODAY)).toBe(0);
        expect(effectiveStreak(5, 'not-a-day', TODAY)).toBe(0);
        expect(effectiveStreak(0, TODAY, TODAY)).toBe(0);
        expect(effectiveStreak(null, TODAY, TODAY)).toBe(0);
        expect(effectiveStreak(-2, TODAY, TODAY)).toBe(0);
        expect(dayBefore('nope')).toBeNull();
    });

    it('defaults today to the Manila calendar day', () => {
        expect(effectiveStreak(2, todayManila())).toBe(2);
        expect(effectiveStreak(2, dayBefore(dayBefore(todayManila())))).toBe(0);
    });
});

describe('longestStreak — the best run in a study calendar', () => {
    it('counts consecutive answered days, across month ends', () => {
        expect(longestStreak({
            '2026-09-29': 4, '2026-09-30': 2, '2026-10-01': 1, // 3 in a row
            '2026-10-03': 5, '2026-10-04': 0, '2026-10-05': 2,  // a zero breaks the run
        })).toBe(3);
        expect(longestStreak({ '2026-12-31': 1, '2027-01-01': 1 })).toBe(2);
    });

    it('is 0 for an empty or missing calendar, and ignores malformed keys', () => {
        expect(longestStreak({})).toBe(0);
        expect(longestStreak(null)).toBe(0);
        expect(longestStreak({ total: 9, '2026-10-01': 1 })).toBe(1);
    });
});

describe('currentRun — the run of study days ending on the latest one', () => {
    it('counts back from the newest day, in any order, each day once', () => {
        expect(currentRun(['2026-12-22', '2026-12-20', '2026-12-21', '2026-12-21'])).toBe(3);
        expect(currentRun(['2026-12-22', '2026-12-20'])).toBe(1);
        expect(currentRun(['2026-12-31', '2027-01-01'])).toBe(2);
    });

    it('is 0 with no days, and ignores malformed ones', () => {
        expect(currentRun([])).toBe(0);
        expect(currentRun(null)).toBe(0);
        expect(currentRun(['2026-12-22', 'total', null])).toBe(1);
    });
});

describe('lastStudyDay — the newest day with answers', () => {
    it('takes the later of lastActiveDate and the newest non-empty calendar day', () => {
        expect(lastStudyDay({ lastActiveDate: '2026-10-05', activityCalendar: { '2026-10-07': 3 } })).toBe('2026-10-07');
        expect(lastStudyDay({ lastActiveDate: '2026-10-08', activityCalendar: { '2026-10-07': 3 } })).toBe('2026-10-08');
        expect(lastStudyDay({ activityCalendar: { '2026-10-07': 3, '2026-10-08': 0 } })).toBe('2026-10-07');
    });

    it('is null without evidence, and ignores malformed days', () => {
        expect(lastStudyDay(null)).toBeNull();
        expect(lastStudyDay({})).toBeNull();
        expect(lastStudyDay({ lastActiveDate: 'yesterday', activityCalendar: { total: 9 } })).toBeNull();
    });

    it('counts tomorrow (a clock a little ahead) but ignores days further ahead', () => {
        const stats = { activityCalendar: { '2026-10-07': 3, '2026-10-09': 1, '2027-03-01': 2 }, lastActiveDate: '2031-01-01' };
        expect(lastStudyDay(stats, '2026-10-08')).toBe('2026-10-09');
        expect(lastStudyDay(stats, '2026-10-07')).toBe('2026-10-07');
        expect(dayAfter('2026-12-31')).toBe('2027-01-01');
        expect(dayAfter('2028-02-28')).toBe('2028-02-29');
        expect(dayAfter('nope')).toBeNull();
    });
});

describe('clampDisplayName — a name as the server stores it', () => {
    it('trims, cuts to the limit and trims again, so it matches the stored name', () => {
        expect(clampDisplayName('  Engr. Cruz  ')).toBe('Engr. Cruz');
        // The 32nd character is a space: the cut must not keep it.
        expect(clampDisplayName('Engr. Juan Miguel dela Cruz San Jose Reyes')).toBe('Engr. Juan Miguel dela Cruz San');
        expect(clampDisplayName('x'.repeat(40))).toHaveLength(DISPLAY_NAME_MAX);
        expect(clampDisplayName(null)).toBe('');
    });

    it('never splits an emoji, and stays within the limit in UTF-16 units', () => {
        const name = 'a'.repeat(31) + '\u{1F50C}';
        const clamped = clampDisplayName(name);
        expect(clamped).toBe('a'.repeat(31));
        expect(clampDisplayName('\u{26A1}'.repeat(40)).length).toBeLessThanOrEqual(DISPLAY_NAME_MAX);
    });
});

describe('nextManilaMidnight', () => {
    it('is the next 00:00 in Manila (16:00 UTC), never the current instant', () => {
        const at = (iso) => new Date(nextManilaMidnight(Date.parse(iso))).toISOString();
        expect(at('2026-10-08T10:00:00+08:00')).toBe('2026-10-08T16:00:00.000Z');
        expect(at('2026-10-08T23:59:59+08:00')).toBe('2026-10-08T16:00:00.000Z');
        expect(at('2026-10-09T00:00:00+08:00')).toBe('2026-10-09T16:00:00.000Z');
        expect(at('2026-12-31T20:00:00+08:00')).toBe('2026-12-31T16:00:00.000Z');
    });
});

describe('DISPLAY_NAME_MAX', () => {
    it('is the 32-character limit the profile route and the name inputs share', () => {
        expect(DISPLAY_NAME_MAX).toBe(32);
    });
});

describe('outside scores — self-reported, display only', () => {
    const ok = { title: 'RC Preboard 2', takenOn: '2026-10-01', subject: 'EE', score: 72, total: 100 };

    it('isIsoDay accepts only real calendar days', () => {
        expect(isIsoDay('2028-02-29')).toBe(true);
        expect(isIsoDay('2026-02-30')).toBe(false);
        expect(isIsoDay('2026-1-05')).toBe(false);
        expect(isIsoDay(null)).toBe(false);
    });

    it('normalises the subject spellings people type', () => {
        expect(normalizeOutsideSubject('math')).toBe('Mathematics');
        expect(normalizeOutsideSubject(' Electrical Engineering ')).toBe('EE');
        expect(normalizeOutsideSubject('All three')).toBe('ALL');
        expect(normalizeOutsideSubject('Physics')).toBeNull();
        expect(OUTSIDE_SCORE_SUBJECTS).toEqual(['Mathematics', 'ESAS', 'EE', 'ALL']);
    });

    it('validates an entry the same way on both sides', () => {
        expect(outsideScoreErrors(ok, '2026-10-08')).toEqual({});
        expect(Object.keys(outsideScoreErrors({ ...ok, takenOn: '2026-10-09' }, '2026-10-08'))).toEqual(['takenOn']);
        expect(Object.keys(outsideScoreErrors({ ...ok, score: 101 }, '2026-10-08'))).toEqual(['score']);
        expect(Object.keys(outsideScoreErrors({ ...ok, total: 0 }, '2026-10-08'))).toEqual(['total']);
        expect(Object.keys(outsideScoreErrors({ ...ok, total: OUTSIDE_SCORE_LIMITS.maxTotal + 1 }, '2026-10-08'))).toEqual(['total']);
        expect(Object.keys(outsideScoreErrors({ ...ok, score: '', title: '' }, '2026-10-08')).sort()).toEqual(['score', 'title']);
        expect(outsideScoreErrors({ ...ok, score: 0 }, '2026-10-08')).toEqual({}); // a zero is a real score
        expect(outsideScoreErrors({ ...ok, score: 72.5 }, '2026-10-08')).toEqual({}); // half points happen
    });

    it('summarises each subject oldest to newest, with the change since the first', () => {
        const entries = [
            { ...ok, takenOn: '2026-09-20', score: 60 },
            { ...ok, takenOn: '2026-10-05', score: 75 },
            { ...ok, takenOn: '2026-09-01', score: 55 },
            { ...ok, subject: 'ESAS', score: 40, total: 50 },
        ];
        const { subjects, overall } = outsideScoreSummary(entries);
        const ee = subjects.find((s) => s.subject === 'EE');
        expect(ee).toMatchObject({ count: 3, first: 55, latest: 75, change: 20, points: [55, 60, 75], average: 63.3 });
        expect(subjects.find((s) => s.subject === 'ESAS')).toMatchObject({ count: 1, average: 80, change: null });
        expect(subjects.find((s) => s.subject === 'Mathematics')).toMatchObject({ count: 0, average: null });
        expect(overall).toEqual({ count: 4, average: 67.5 });
    });

    it('a retest compares in percentage points with its first try', () => {
        expect(outsideScorePercent({ score: 45, total: 60 })).toBe(75);
        expect(retestDelta({ score: 45, total: 60 }, { score: 30, total: 50 })).toBe(15);
        expect(retestDelta({ score: 45, total: 60 }, null)).toBeNull();
    });
});

describe('syllabus checklist — read, drilled, covered', () => {
    it('ticks Drilled itself at 20 answers, or 10 at Developing mastery or better', () => {
        expect(AUTO_DRILL_ANSWERS).toBe(20);
        expect(AUTO_DRILL_MIN_ANSWERS).toBe(10);
        expect(isAutoDrilled({ attempts: 19, pMastery: 0.2 })).toBe(false);
        expect(isAutoDrilled({ attempts: 20, pMastery: null })).toBe(true);
        expect(isAutoDrilled({ attempts: 9, pMastery: 0.95 })).toBe(false);
        expect(isAutoDrilled({ attempts: 10, pMastery: 0.45 })).toBe(true);
        expect(isAutoDrilled({ attempts: 10, pMastery: 0.44 })).toBe(false);
        expect(isAutoDrilled({ attempts: 10, pMastery: null })).toBe(false);
    });

    it('a topic is covered once read and drilled; watching is optional', () => {
        expect(isTopicCovered({ read: true, drilled: true })).toBe(true);
        expect(isTopicCovered({ read: true, attempts: 25 })).toBe(true);
        expect(isTopicCovered({ read: false, drilled: true, watched: true })).toBe(false);
        expect(isTopicCovered({ read: true, watched: true })).toBe(false);
        expect(isTopicDrilled({ drilled: false, attempts: 30 })).toBe(true);
    });

    it('weights overall coverage by the board, over the subjects that have topics', () => {
        const rows = [
            { subject: 'Mathematics', read: true, drilled: true },
            { subject: 'EE', read: true, drilled: true },
            { subject: 'EE', read: true },
        ];
        const { subjects, overall } = syllabusCoverage(rows, { Mathematics: 0.25, ESAS: 0.30, EE: 0.45 });
        expect(subjects.map((s) => [s.subject, s.covered, s.total, s.percent])).toEqual([
            ['Mathematics', 1, 1, 100], ['ESAS', 0, 0, 0], ['EE', 1, 2, 50],
        ]);
        // (0.25 × 1 + 0.45 × 0.5) / (0.25 + 0.45): ESAS has no topics, so it can't drag the total down.
        expect(overall).toEqual({ total: 3, covered: 2, percent: 67.9 });
        expect(syllabusCoverage([]).overall).toEqual({ total: 0, covered: 0, percent: 0 });
    });

    it('checks one topic’s full state the same way on both sides', () => {
        const ok = { read: true, watched: false, drilled: false, startedOn: '2026-10-01', finishedOn: null, note: null };
        expect(syllabusProgressErrors(ok)).toEqual({});
        expect(Object.keys(syllabusProgressErrors({ read: true }))).toEqual(['watched', 'drilled']);
        expect(Object.keys(syllabusProgressErrors({ ...ok, finishedOn: '2026-09-30' }))).toEqual(['finishedOn']);
        expect(Object.keys(syllabusProgressErrors({ ...ok, note: 'x'.repeat(SYLLABUS_NOTE_MAX + 1) }))).toEqual(['note']);
        expect(SYLLABUS_SUBJECTS).toEqual(['Mathematics', 'ESAS', 'EE']);
    });
});

describe('shared contract — board pace and the Gauntlet ladder', () => {
    it('reads the board pace off the PRC format', () => {
        expect(['Mathematics', 'Math', 'ESAS', 'EE', 'Unknown'].map(shared.boardPaceSeconds)).toEqual([180, 180, 144, 216, null]);
    });

    it('has one ladder: seven tiers, subject boards from level 5, a 12-hour lock', () => {
        expect(shared.GAUNTLET_TIERS.map((t) => t.level)).toEqual([1, 2, 3, 4, 5, 6, 7]);
        expect(shared.SUBJECT_UNLOCK_LEVEL).toBe(5);
        expect(shared.GAUNTLET_LOCK_MS).toBe(12 * 3600 * 1000);
        const d = shared.decideGauntletOutcome({ tier: shared.getGauntletTier(1), state: { level: 1 }, subjectScores: { Mathematics: 90, ESAS: 90, EE: 90 }, finishedAtMs: 0 });
        expect(d.outcome).toBe('advanced');
    });
});

describe('shared contract — the order answer choices are shown in', () => {
    // The same key must give the same order on the device and on the server:
    // a sitting's review rebuilds the order the learner saw from it.
    it('one seeded order, with a closing option kept last', () => {
        expect(shared.orderOptions(['w', 'x', 'y', 'z', 'All of the above'], 'contract|q1')).toEqual(['z', 'x', 'w', 'y', 'All of the above']);
        expect(shared.shuffleWithKey([1, 2, 3, 4, 5], 'contract')).toEqual([2, 1, 5, 4, 3]);
        expect(shared.OPTION_ORDER_VERSION).toBe('seeded-v1');
    });
});

describe('shared contract — printed paper sets', () => {
    // The API re-scores every scanned sheet and recomputes the key version
    // with these functions; the app shows its instant result and prints the
    // key version in the QR with the same ones. Pinned values, so the two
    // sides can't drift apart.
    const paperItem = (n, subject, answerIndex) => ({ n, subject, text: `Q${n}`, options: ['a', 'b', 'c', 'd'], answer: '', answerIndex });
    const PAPER_ITEMS = [paperItem(1, 'Mathematics', 0), paperItem(2, 'ESAS', 1), paperItem(3, 'EE', 2), paperItem(4, 'EE', -1)];
    const PAPER_SECTIONS = [{ subject: 'Mathematics', from: 1, to: 1 }, { subject: 'ESAS', from: 2, to: 2 }, { subject: 'EE', from: 3, to: 4 }];

    it('has one set of limits and one id format', () => {
        expect(shared.PAPER_SET_LIMITS).toEqual({
            items: 150, options: 6, stem: 8000, option: 1500, explanation: 16000, title: 120, takerName: 80,
            bytes: 1000000, perUser: 300, sheetsPerSet: 1000,
        });
        expect(shared.PAPER_PROFILES).toEqual(['prc_subject', 'prc_blended', 'custom']);
        expect(shared.PAPER_KINDS).toEqual(['a4', 'letter', 'long']);
        expect(shared.PRINT_ID_ALPHABET).toBe('0123456789ABCDEFGHJKMNPQRSTVWXYZ');
        expect(shared.PRINT_ID_RE.test('K7P29QXAM3TD')).toBe(true);
        expect(shared.PRINT_ID_RE.test('K7P29QXAM3TU')).toBe(false);
        expect(shared.formatPrintId('K7P29QXAM3TD')).toBe('K7P2-9QXA-M3TD');
        expect(shared.normalizePrintId('k7p2 9qxa m3td')).toBe('K7P29QXAM3TD');
        expect(['AB*-', 'ab', 'G', ''].map((a) => shared.ANSWER_RE.test(a))).toEqual([true, false, false, false]);
    });

    it('hashes the key the same way: the version moves with an answer letter, not with wording', () => {
        expect(shared.keyVersionOf(shared.effectiveItems(PAPER_ITEMS, {}))).toBe('1sy8h82');
        expect(shared.paperSetHash('ABC-')).toBe('1sy8h82');
        expect(shared.keyVersionOf(shared.effectiveItems(PAPER_ITEMS, { 1: { text: 'Reworded' } }))).toBe('1sy8h82');
        expect(shared.keyVersionOf(shared.effectiveItems(PAPER_ITEMS, { 3: { answerIndex: 0 } }))).toBe('117kqgk');
    });

    it('scores a sheet the same way: blank and double marks score 0, an unmatched key is not scored', () => {
        const items = shared.effectiveItems(PAPER_ITEMS, {});
        expect(shared.scorePaperSheet({ items, sections: PAPER_SECTIONS, profile: 'prc_blended' }, 'A-CB')).toEqual({
            correct: 2, scored: 3, total: 4, percent: 66.7,
            sections: [
                { subject: 'Mathematics', correct: 1, total: 1, percent: 100 },
                { subject: 'ESAS', correct: 0, total: 1, percent: 0 },
                { subject: 'EE', correct: 1, total: 1, percent: 100 },
            ],
            generalAverage: 70,
            verdict: 'CONDITIONAL PASS',
            perItem: ['right', 'blank', 'right', 'unscored'],
        });
        const custom = shared.scorePaperSheet({ items, sections: PAPER_SECTIONS, profile: 'custom' }, 'AB*A');
        expect(custom).toMatchObject({ correct: 2, scored: 3, generalAverage: null, verdict: null });
        expect(custom.perItem).toEqual(['right', 'right', 'multiple', 'unscored']);
    });

    it('lays edits over the drawn items and checks them the same way', () => {
        const [first, second] = shared.effectiveItems(PAPER_ITEMS, { 2: { options: ['x', 'y'], answerIndex: 1 } });
        expect(first).toMatchObject({ edited: false, answerLetter: 'A' });
        expect(second).toMatchObject({ edited: true, options: ['x', 'y'], answer: 'y', answerLetter: 'B' });
        expect(shared.itemEditErrors({ text: 'Fine', explanation: null })).toEqual({});
        expect(Object.keys(shared.itemEditErrors({ text: ' ', options: ['a', 'a'] })).sort()).toEqual(['answerIndex', 'options', 'text']);
    });
});

describe('shared contract — the board rating calculator', () => {
    const part = (subject, score, total = 100) => ({ subject, score, total });

    it('rates a full board on the weighted average, with the verdict gradeBoardExam gives', () => {
        const rating = shared.rateBoard([part('EE', 64), part('Mathematics', 90), part('ESAS', 60)]);
        expect(rating).toEqual({
            subjects: [
                { subject: 'Mathematics', percent: 90, belowFloor: false },
                { subject: 'ESAS', percent: 60, belowFloor: false },
                { subject: 'EE', percent: 64, belowFloor: false },
            ],
            generalAverage: 69.3,
            verdict: 'FAILED',
            complete: true,
        });
        expect(rating.generalAverage).toBe(shared.gradeBoardExam({ Mathematics: 90, ESAS: 60, EE: 64 }).generalAverage);
        expect(shared.rateBoard([part('Math', 100), part('ESAS', 100), part('EE', 45)]))
            .toMatchObject({ generalAverage: 75.25, verdict: 'CONDITIONAL PASS' });
        expect(shared.rateBoard([part('Mathematics', 30, 40), part('ESAS', 70), part('EE', 80)]).subjects[0].percent).toBe(75);
    });

    it('gives no rating until all three subjects are in', () => {
        expect(shared.rateBoard([part('EE', 64)])).toEqual({
            subjects: [{ subject: 'EE', percent: 64, belowFloor: false }],
            generalAverage: null,
            verdict: null,
            complete: false,
        });
        expect(shared.rateBoard([part('EE', 101), part('ESAS', 70), part('Mathematics', 70)]).complete).toBe(false);
        expect(shared.rateBoard([])).toMatchObject({ subjects: [], complete: false });
    });

    it('finds the smallest whole score that passes outright, on the same rounding', () => {
        expect(shared.scoreNeeded({ known: [part('Mathematics', 72), part('ESAS', 65)], subject: 'EE' }))
            .toEqual({ items: 73, of: 100, percent: 73 });
        // 12.5 + 15 + 0.45x >= 70 needs x >= 94.4
        expect(shared.scoreNeeded({ known: [part('Mathematics', 50), part('ESAS', 50)], subject: 'EE' }))
            .toEqual({ items: 95, of: 100, percent: 95 });
        // Already past the average: the floor is what's left to clear.
        expect(shared.scoreNeeded({ known: [part('Mathematics', 95), part('ESAS', 95)], subject: 'EE' }))
            .toEqual({ items: 50, of: 100, percent: 50 });
        expect(shared.scoreNeeded({ known: [part('Mathematics', 80), part('ESAS', 80)], subject: 'EE', items: 50 }))
            .toEqual({ items: 29, of: 50, percent: 58 });
    });

    it('says when no score can pass, and why', () => {
        expect(shared.scoreNeeded({ known: [part('ESAS', 50), part('EE', 50)], subject: 'Mathematics' }))
            .toEqual({ unreachable: true, of: 100 });
        expect(shared.scoreNeeded({ known: [part('Mathematics', 40), part('ESAS', 49.5)], subject: 'EE' }))
            .toEqual({ blockedBy: ['Mathematics', 'ESAS'] });
        expect(shared.scoreNeeded({ known: [part('Mathematics', 72)], subject: 'EE' })).toBeNull();
        expect(shared.scoreNeeded({ known: [part('Mathematics', 72), part('ESAS', 65)], subject: 'Physics' })).toBeNull();
    });
});

describe('shared contract — the outside-score assessment log', () => {
    const parts = [
        { subject: 'Mathematics', score: 70, total: 100 },
        { subject: 'ESAS', score: 60, total: 100 },
        { subject: 'EE', score: 80, total: 100 },
    ];
    const board = { title: 'PB 3', takenOn: '2026-10-01', subject: 'ALL', score: 210, total: 300, parts };

    it('checks the log fields the same way on both sides; absent or null is "not recorded"', () => {
        expect(shared.outsideScoreErrors({ ...board, minutesUsed: 600, guessed: 5, skipped: 3, improveTopicIds: ['t1'] }, '2026-10-28')).toEqual({});
        expect(shared.outsideScoreErrors({ ...board, parts: null, minutesUsed: null }, '2026-10-28')).toEqual({});
        expect(Object.keys(shared.outsideScoreErrors({ ...board, subject: 'EE' }, '2026-10-28'))).toEqual(['parts']);
        expect(Object.keys(shared.outsideScoreErrors({ ...board, parts: [parts[0], parts[0]] }, '2026-10-28'))).toEqual(['parts']);
        expect(Object.keys(shared.outsideScoreErrors({ ...board, minutesUsed: 901 }, '2026-10-28'))).toEqual(['minutesUsed']);
        expect(Object.keys(shared.outsideScoreErrors({ ...board, guessed: 200, skipped: 101 }, '2026-10-28'))).toEqual(['skipped']);
        const eleven = Array.from({ length: 11 }, (_, i) => `t${i}`);
        expect(Object.keys(shared.outsideScoreErrors({ ...board, improveTopicIds: eleven }, '2026-10-28'))).toEqual(['improveTopicIds']);
    });

    it('sums the parts, and remarks: a verdict for all three, a mark for one subject', () => {
        expect(shared.outsidePartsTotals([{ subject: 'EE', score: 80.5, total: 100 }, parts[0]])).toEqual({ score: 150.5, total: 200 });
        expect(shared.outsidePartsTotals([])).toBeNull();
        expect(shared.outsideScoreRemark(board)).toEqual({ kind: 'verdict', verdict: 'PASSED', generalAverage: 71.5 });
        expect(shared.outsideScoreRemark({ ...board, parts: parts.slice(0, 2) })).toBeNull();
        expect(['72', '69', '49'].map((score) => shared.outsideScoreRemark({ subject: 'EE', score: Number(score), total: 100 }).kind))
            .toEqual(['mark', 'under', 'floor']);
    });

    it('holds the pace to the board: per subject, or the whole board for all three', () => {
        expect(shared.outsidePace({ subject: 'EE', total: 100, minutesUsed: 300 })).toEqual({ perItem: 3, boardPerItem: 3.6 });
        expect(shared.outsidePace({ ...board, minutesUsed: 725 })).toEqual({ perItem: 2.4, boardPerItem: 3 });
        expect(shared.outsidePace({ subject: 'EE', total: 100 })).toBeNull();
    });

    it('ranks the topics flagged to improve, most flagged first, within a window', () => {
        const entries = [
            { takenOn: '2026-10-01', improveTopicIds: ['a', 'b'] },
            { takenOn: '2026-10-20', improveTopicIds: ['b', 'b'] },
            { takenOn: '2026-08-01', improveTopicIds: ['c'] },
        ];
        expect(shared.flaggedTopics(entries, '2026-09-01')).toEqual([
            { topicId: 'b', count: 2, lastTakenOn: '2026-10-20' },
            { topicId: 'a', count: 1, lastTakenOn: '2026-10-01' },
        ]);
    });
});

describe('shared contract — key dates and rest days', () => {
    const pb = { kind: 'preboard', title: 'RC Preboard 2', startsOn: '2026-11-07' };

    it('checks a key date the same way on both sides', () => {
        expect(shared.keyDateErrors(pb)).toEqual({});
        expect(shared.keyDateErrors({ ...pb, kind: 'coaching', endsOn: '2026-11-09', subject: 'ALL', topicIds: ['t1'] })).toEqual({});
        expect(Object.keys(shared.keyDateErrors({ ...pb, kind: 'party' }))).toEqual(['kind']);
        expect(Object.keys(shared.keyDateErrors({ ...pb, endsOn: '2026-11-06' }))).toEqual(['endsOn']);
        expect(Object.keys(shared.keyDateErrors({ ...pb, endsOn: '2026-12-08' }))).toEqual(['endsOn']); // over 31 days
        expect(shared.KEY_DATE_KINDS).toEqual(['preboard', 'coaching', 'deadline', 'rest', 'personal', 'lecture']);
        // A lecture (review-center mode) names the topic it covers.
        expect(Object.keys(shared.keyDateErrors({ ...pb, kind: 'lecture' }))).toEqual(['topicIds']);
        expect(shared.keyDateErrors({ ...pb, kind: 'lecture', topicIds: ['t1'] })).toEqual({});
    });

    it('checks the plan preferences: distinct weekdays 0-6, at least one study day', () => {
        expect(shared.planPrefsErrors({ restWeekdays: [0, 6], reviewMode: 'self' })).toEqual({});
        expect(Object.keys(shared.planPrefsErrors({ restWeekdays: [0, 0], reviewMode: 'self' }))).toEqual(['restWeekdays']);
        expect(Object.keys(shared.planPrefsErrors({ restWeekdays: [0, 1, 2, 3, 4, 5, 6], reviewMode: 'center' }))).toEqual(['restWeekdays']);
        expect(Object.keys(shared.planPrefsErrors({ restWeekdays: [], reviewMode: 'x' }))).toEqual(['reviewMode']);
    });

    it('expands spans day by day, reads the weekday from the date, and finds the next date', () => {
        const map = shared.keyDayMap([{ kind: 'coaching', startsOn: '2026-10-30', endsOn: '2026-11-02' }, { kind: 'rest', startsOn: '2026-11-05' }], '2026-10-31', '2026-11-30');
        expect([...map.keys()]).toEqual(['2026-10-31', '2026-11-01', '2026-11-02', '2026-11-05']);
        expect(shared.weekdayOf('2026-11-01')).toBe(0); // a Sunday
        expect(shared.isRestDay('2026-11-01', [0], map)).toBe(true);
        expect(shared.isRestDay('2026-11-05', [], map)).toBe(true);
        expect(shared.isRestDay('2026-11-03', [0], map)).toBe(false);
        expect(shared.nextKeyDate([pb, { kind: 'rest', startsOn: '2026-10-29' }], '2026-10-28')).toEqual({ entry: pb, inDays: 10 });
        expect(shared.nextKeyDate([{ ...pb, startsOn: '2026-10-25', endsOn: '2026-10-30' }], '2026-10-28').inDays).toBe(0);
        expect(shared.nextKeyDate([{ ...pb, startsOn: '2026-10-01' }], '2026-10-28')).toBeNull();
    });
});

describe('shared contract — sets to finish and personal links', () => {
    it('checks a set the same way on both sides', () => {
        const s = { collection: 'Past boards', title: 'April 2025', subject: 'ALL', status: 'todo' };
        expect(shared.practiceSetErrors(s)).toEqual({});
        expect(Object.keys(shared.practiceSetErrors({ ...s, status: 'maybe', subject: 'Physics' })).sort()).toEqual(['status', 'subject']);
        expect(Object.keys(shared.practiceSetErrors({ ...s, collection: '', title: ' ' })).sort()).toEqual(['collection', 'title']);
    });

    it('makes numbered and past-board sets, newest board first, capped per template', () => {
        expect(shared.numberedSets({ collection: 'RC refresher', to: 3 }).map((x) => x.title)).toEqual(['Set 1', 'Set 2', 'Set 3']);
        expect(shared.numberedSets({ collection: 'X', from: 1, to: 500 })).toHaveLength(shared.PRACTICE_SET_LIMITS.bulk);
        expect(shared.pastBoardSets({ fromYear: 2024, toYear: 2025, months: [4, 9] }).map((x) => x.title))
            .toEqual(['September 2025', 'April 2025', 'September 2024', 'April 2024']);
        expect(shared.pastBoardSets({ fromYear: 2024, toYear: 2025, months: [] })).toEqual([]);
    });

    it('groups sets by collection with a done count', () => {
        const groups = shared.setCollections([
            { collection: 'A', title: 'Set 2', sortOrder: 2, status: 'done' },
            { collection: 'B', title: 'x', sortOrder: 0, status: 'todo' },
            { collection: 'A', title: 'Set 1', sortOrder: 1, status: 'todo' },
        ]);
        expect(groups.map((g) => [g.collection, g.sets.map((x) => x.title), g.done])).toEqual([['A', ['Set 1', 'Set 2'], 1], ['B', ['x'], 0]]);
    });

    it('takes only web addresses, and names what a link points at', () => {
        expect(shared.linkUrl('drive.google.com/drive/folders/x')).toBe('https://drive.google.com/drive/folders/x');
        expect(shared.linkUrl('javascript:alert(1)')).toBeNull();
        expect(shared.linkUrl('ftp://example.com')).toBeNull();
        expect(['https://docs.google.com/forms/d/x', 'forms.gle/x', 'https://docs.google.com/document/d/x', 'youtu.be/x', 'https://quizlet.com/1', 'example.com']
            .map(shared.linkKind)).toEqual(['quiz', 'quiz', 'drive', 'video', 'flashcards', 'link']);
        expect(Object.keys(shared.userLinkErrors({ title: 'x', url: 'mailto:a@b.c', subject: 'EE' }))).toEqual(['url']);
    });
});

describe('shared contract — the learner’s own topic rating', () => {
    it('takes how sure in five steps and dread from 0 to 4, both optional', () => {
        expect(shared.SELF_CONFIDENCE_LEVELS).toEqual([0, 25, 50, 75, 100]);
        expect(shared.DREAD_LEVELS).toEqual([0, 1, 2, 3, 4]);
        const ok = { read: false, watched: false, drilled: false };
        expect(shared.syllabusProgressErrors(ok)).toEqual({});
        expect(shared.syllabusProgressErrors({ ...ok, confidence: 75, dread: 0 })).toEqual({});
        expect(Object.keys(shared.syllabusProgressErrors({ ...ok, confidence: 30, dread: 7 })).sort()).toEqual(['confidence', 'dread']);
    });
});

describe('shared contract — review phases', () => {
    it('names the phase from the days left, the same on both sides', () => {
        expect([200, 121, 120, 61, 60, 15, 14, 4, 3, 1, 0].map((d) => shared.reviewPhase(d).id))
            .toEqual(['foundations', 'foundations', 'practice', 'practice', 'refresher', 'refresher', 'final', 'final', 'eve', 'eve', 'exam']);
        expect(shared.reviewPhase(-1)).toBeNull();
        expect(shared.reviewPhase(null)).toBeNull();
    });

    it('brings the timed sittings closer as the exam nears', () => {
        expect(shared.PHASE_MOCK_EVERY).toEqual({ foundations: 7, practice: 7, refresher: 5, final: 4, eve: null, exam: null });
    });
});

describe('shared contract — reading a model’s JSON answer', () => {
    it('takes clean JSON as it is', () => {
        expect(shared.parseModelJson('{"items":[]}')).toEqual({ ok: true, value: { items: [] }, text: '{"items":[]}' });
    });

    it('drops fences and prose, and repairs single-backslash LaTeX', () => {
        const fence = '`'.repeat(3);
        const out = shared.parseModelJson(`Sure.\n${fence}json\n{"f":"\\sqrt{2}"}\n${fence}`);
        expect(out.ok).toBe(true);
        expect(out.value).toEqual({ f: '\\sqrt{2}' });
        expect(JSON.parse(out.text)).toEqual({ f: '\\sqrt{2}' });
    });

    it('reports an answer cut off before it finished, and one with no JSON at all', () => {
        expect(shared.parseModelJson('{"items":[{"q":"What is')).toMatchObject({ ok: false, reason: 'truncated' });
        expect(shared.parseModelJson('Sorry, I cannot help.')).toMatchObject({ ok: false, reason: 'invalid' });
        expect(shared.parseModelJson('  ')).toMatchObject({ ok: false, reason: 'empty' });
    });
});
