import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'fs';
import path from 'path';

// The Library's summary, the bank totals and readiness's topic count each
// scanned the whole bank. One grouped scan now answers all three, kept until a
// question changes or 30 minutes pass.

const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: async (token) => ({ uid: token, email: `${token}@example.com` }) });

const prisma = require('../src/config/db');
const questionBankCache = require('../src/services/questionBankCache');
const { getBankCounts, tally } = require('../src/services/bankCounts');

const row = (subject, subtopic, topic, n, isFlagged = false) => ({ subject, subtopic, topic, isFlagged, n });
const MINUTE = 60 * 1000;

beforeEach(() => { questionBankCache.invalidateAll(); });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('tally', () => {
    it('hidden questions count in the totals and nowhere else', () => {
        const c = tally([row('EE', 'Machines', 'Machines', 5), row('EE', 'Machines', 'Machines', 2, true), row('EE', 'Hidden only', 'Hidden only', 4, true)]);
        expect(c.stats).toEqual({ total: 11, math: 0, esas: 0, ee: 11 });
        expect(c.vault).toEqual({ EE_Machines: 5 });
        expect(c.topicCount).toBe(1);
    });

    it('a topic is the linked one first, the label otherwise', () => {
        const c = tally([row('EE', 'Transformers', 'Machines', 1), row('EE', 'Motors', 'Machines', 1), row('EE', 'Machines', null, 1), row('EE', 'Relays', null, 1), row('EE', null, null, 1)]);
        expect(c.topicCount).toBe(2);
        expect(Object.keys(c.vault).sort()).toEqual(['EE_Machines', 'EE_Motors', 'EE_Relays', 'EE_Transformers', 'EE_Uncategorized']);
    });

    it('spellings merge in the summary, stray spaces and missing labels too', () => {
        const c = tally([row('Math', 'Algebra', null, 2), row('Mathematics', ' Algebra ', null, 3), row('EE', '', null, 1), row('EE', null, null, 1)]);
        const math = Object.entries(c.vault).filter(([k]) => k.endsWith('_Algebra'));
        expect(math).toHaveLength(1);
        expect(math[0][1]).toBe(5);
        expect(c.vault.EE_Uncategorized).toBe(2);
        expect(c.stats).toEqual({ total: 7, math: 5, esas: 0, ee: 2 });
    });

    it('a subject under a spelling the totals don’t list counts in the total only, as before', () => {
        expect(tally([row('Electrical', 'Machines', null, 3), row('ESAS', 'Physics', null, 1)]).stats).toEqual({ total: 4, math: 0, esas: 1, ee: 0 });
    });
});

describe('getBankCounts', () => {
    const scan = (rows = [row('EE', 'Machines', 'Machines', 5)]) => vi.spyOn(prisma, '$queryRaw').mockResolvedValue(rows);

    it('one scan answers everyone asking at once, and everyone after', async () => {
        const raw = scan();
        const [a, b] = await Promise.all([getBankCounts(), getBankCounts()]);
        expect(await getBankCounts()).toEqual(a);
        expect(b).toEqual(a);
        expect(raw).toHaveBeenCalledTimes(1);
    });

    it('is kept for 30 minutes', async () => {
        vi.useFakeTimers({ now: new Date('2026-12-22T00:00:00Z'), toFake: ['Date'] });
        const raw = scan();
        await getBankCounts();
        vi.setSystemTime(new Date(Date.now() + 29 * MINUTE));
        await getBankCounts();
        expect(raw).toHaveBeenCalledTimes(1);
        vi.setSystemTime(new Date(Date.now() + 2 * MINUTE));
        await getBankCounts();
        expect(raw).toHaveBeenCalledTimes(2);
    });

    it('a scan that began before an edit is not kept', async () => {
        let finish;
        const raw = vi.spyOn(prisma, '$queryRaw')
            .mockImplementationOnce(() => new Promise((r) => { finish = () => r([row('EE', 'Machines', null, 1)]); }))
            .mockResolvedValue([row('EE', 'Machines', null, 2)]);
        const before = getBankCounts();
        questionBankCache.invalidateAll(); // an admin's edit lands meanwhile
        const after = getBankCounts();     // and is asked for before the old scan ends
        finish();
        expect((await before).stats.total).toBe(1);
        expect((await after).stats.total).toBe(2);
        expect((await getBankCounts()).stats.total).toBe(2);
        expect(raw).toHaveBeenCalledTimes(2);
    });

    it('a failed scan reaches the caller and is not kept', async () => {
        const raw = vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('db down')).mockResolvedValue([row('EE', 'Machines', null, 2)]);
        await expect(getBankCounts()).rejects.toThrow('db down');
        expect((await getBankCounts()).stats.total).toBe(2);
        expect(raw).toHaveBeenCalledTimes(2);
    });
});

describe('the routes that read it', () => {
    it('the summary, the totals and readiness share one scan', async () => {
        vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: 'u1' });
        vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ thetaRating: 0, standardError: 1 });
        const scans = [];
        vi.spyOn(prisma, '$queryRaw').mockImplementation(async (sql) => {
            const text = sql.join('?');
            if (text.includes('"QuestionAttempt"')) return [{ n: 0 }];
            scans.push(text);
            return [row('EE', 'Machines', 'Machines', 5), row('Mathematics', 'Algebra', 'Algebra', 2, true)];
        });
        vi.spyOn(prisma.questionAttempt, 'count').mockRejectedValue(new Error('stop here'));
        const app = express();
        app.use(express.json());
        app.use('/api/questions', require('../src/routes/questionRoutes'));
        app.use('/api/metadata', require('../src/routes/metadataRoutes'));
        app.use('/api/readiness', require('../src/routes/readinessRoutes'));
        const get = (url) => request(app).get(url).set('Authorization', 'Bearer u1');

        expect((await get('/api/metadata/vault')).body).toEqual({ EE_Machines: 5 });
        expect((await get('/api/questions/stats')).body).toEqual({ total: 7, math: 2, esas: 0, ee: 5 });
        await get('/api/readiness');
        expect(scans).toHaveLength(1);
    });
});

// With counts kept for 30 minutes, a new way of changing questions that forgets
// to clear them would show old numbers for that long.
describe('every file that changes questions is accounted for', () => {
    const CLEARS_ITSELF = ['services/modulePack.js', 'services/optionAudit.js', 'services/repeats.js', 'services/reviewService.js'];
    const BEHIND_THE_ROUTER_HOOK = [ // routes/questionRoutes.js clears after any successful write
        'routes/questionRoutes.js', 'services/keyCheck.js', 'services/questionReplace.js', 'services/questionReports.js',
        'services/topicRelabel.js', // called by configRoutes, which clears
    ];
    const CHANGES_NOTHING_COUNTED = [ // item statistics, subtopic tags and the checked mark only
        'services/answerCheck.js', 'services/calibrationService.js', 'services/subtopicAutoTag.js', 'services/subtopicTagging.js',
    ];

    const src = path.join(__dirname, '../src');
    const files = fs.readdirSync(src, { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js'));
    const read = (f) => fs.readFileSync(path.join(src, f), 'utf8');

    it('and the ones that must clear the counts do', () => {
        const writes = /\.question\.(create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany)\(|(INSERT INTO|UPDATE|DELETE FROM) "Question"(?!\w)/;
        const found = files.filter((f) => writes.test(read(f))).sort();
        expect(found).toEqual([...CLEARS_ITSELF, ...BEHIND_THE_ROUTER_HOOK, ...CHANGES_NOTHING_COUNTED].sort());
        for (const f of [...CLEARS_ITSELF, 'routes/configRoutes.js']) expect(read(f), f).toContain('questionBankCache.invalidateAll()');
        // Learners' Assigned list is kept with them, so its admin routes clear too.
        for (const f of ['routes/questionRoutes.js', 'routes/adminAssignedExamRoutes.js', 'routes/adminExamSectionRoutes.js']) expect(read(f), f).toContain('questionBankCache.clearOnWrite');
    });

    it('and the ones behind the hook are reached through it only', () => {
        const usersOf = (service) => files.filter((f) => new RegExp(`require\\('[./]*services/${service}'\\)|require\\('\\./${service}'\\)`).test(read(f)) && !f.startsWith('engine/')).sort();
        expect(usersOf('keyCheck')).toEqual(['routes/questionRoutes.js']);
        expect(usersOf('questionReports')).toEqual(['routes/questionRoutes.js']);
        expect(files.filter((f) => /\breplaceQuestions\(/.test(read(f))).sort()).toEqual(['routes/questionRoutes.js', 'services/keyCheck.js', 'services/questionReplace.js']);
    });
});
