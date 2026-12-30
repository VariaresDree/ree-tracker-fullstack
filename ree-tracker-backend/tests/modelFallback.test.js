import { describe, it, expect, beforeEach } from 'vitest';
const { chainFor, parseEntry, TASKS, TASK_IDS } = require('../src/config/aiModels');
const { runTask, plan, status } = require('../src/services/ai/aiRouter');
const health = require('../src/services/ai/aiHealth');

const ALL_KEYS = { GROQ_API_KEY: 'g', CEREBRAS_API_KEY: 'c', OPENROUTER_API_KEY: 'o', GEMINI_API_KEY: 'k' };

// A fake clock the router reads, advanced by the fake model calls.
const clock = () => {
    let t = 1_000_000;
    return { now: () => t, advance: (ms) => { t += ms; } };
};

beforeEach(() => {
    health.reset();
    require('../src/services/ai/modelCatalog').resetCatalog();
});

describe('AI model chains', () => {
    it('every task has a non-empty chain of known providers', () => {
        for (const id of TASK_IDS) {
            expect(chainFor(id, {}).length).toBeGreaterThan(0);
        }
    });

    it('parses provider:model, keeping colons inside the model id', () => {
        expect(parseEntry('openrouter:openai/gpt-oss-20b:free')).toEqual({
            id: 'openrouter:openai/gpt-oss-20b:free', provider: 'openrouter', model: 'openai/gpt-oss-20b:free',
        });
        expect(parseEntry('groq:@pick:llama-4| qwen3')).toMatchObject({ provider: 'groq', pick: ['llama-4', 'qwen3'] });
        expect(parseEntry('groq:@pick:')).toBeNull();
        expect(parseEntry('nope:model')).toBeNull();
        expect(parseEntry('groq')).toBeNull();
    });

    it('never asks Groq for more than its free tier takes, and lets Gemini write a long answer', async () => {
        for (const task of ['verify', 'check']) {
            const asked = {};
            const callModelImpl = async ({ provider, maxTokens }) => { asked[provider] = maxTokens; throw new Error('503 unavailable'); };
            await runTask({ task, contents: 'x' }, { env: ALL_KEYS, callModelImpl }).catch(() => {});
            expect(asked).toMatchObject({ gemini: 24_000, groq: 8_000 });
            health.reset();
        }
        // The hourly check leaves learners' first model for last.
        expect(chainFor('check', {}).at(-1).provider).toBe('groq');
    });

    it('learner-facing tasks start on a fast open model, not the biggest Gemini', () => {
        for (const id of ['report', 'explain', 'practice']) {
            expect(TASKS[id].tier).toBe('fast');
            expect(chainFor(id, {})[0].provider).not.toBe('gemini');
        }
        expect(TASKS.report.perModelTimeoutMs).toBeLessThanOrEqual(15_000);
    });

    it('the vision chain holds only models that read images', () => {
        const ids = chainFor('vision', { AI_CHAIN_VISION: 'groq:openai/gpt-oss-120b,gemini:gemini-2.5-flash' }).map((e) => e.id);
        expect(ids).toEqual(['gemini:gemini-2.5-flash']);
    });

    it('AI_CHAIN_<TASK> replaces a chain', () => {
        const ids = chainFor('report', { AI_CHAIN_REPORT: 'cerebras:gpt-oss-120b, gemini:x' }).map((e) => e.id);
        expect(ids).toEqual(['cerebras:gpt-oss-120b', 'gemini:x']);
    });

    it('skips providers without a key', () => {
        const ids = plan('report', { env: { GEMINI_API_KEY: 'k' } }).map((e) => e.provider);
        expect(new Set(ids)).toEqual(new Set(['gemini']));
    });
});

describe('runTask', () => {
    it('falls through failures to the next model and reports what it tried', async () => {
        const c = clock();
        const calls = [];
        const callModelImpl = async ({ provider, model }) => {
            calls.push(`${provider}:${model}`);
            c.advance(500);
            if (calls.length === 1) { const e = new Error('Groq 503: over capacity'); e.kind = 'unavailable'; throw e; }
            return { text: 'Study three-phase power next.' };
        };
        const out = await runTask({ task: 'report', contents: 'hi' }, { env: ALL_KEYS, callModelImpl, now: c.now });
        expect(out.text).toMatch(/three-phase/);
        expect(out.fallbacks).toBe(1);
        expect(out.tried.map((t) => t.status)).toEqual(['unavailable', 'ok']);
        expect(calls[0]).toBe(chainFor('report', {})[0].id);
    });

    it('leaves out the models it is told to avoid, whoever hosts them', async () => {
        const seen = [];
        const callModelImpl = async ({ provider, model }) => { seen.push(`${provider}:${model}`); const e = new Error('busy'); e.kind = 'unavailable'; throw e; };
        await runTask({ task: 'check', contents: 'x', avoid: ['openai/gpt-oss-120b'] }, { env: ALL_KEYS, callModelImpl, now: clock().now }).catch(() => {});
        expect(seen.length).toBeGreaterThan(0);
        expect(seen.filter((id) => id.includes('gpt-oss-120b'))).toEqual([]);
        const only = { CEREBRAS_API_KEY: 'k', GROQ_API_KEY: 'k' };
        await expect(runTask({ task: 'check', contents: 'x', avoid: ['gpt-oss-120b'] }, { env: only, callModelImpl })).rejects.toThrow(/No other AI model/);
    });

    it('cools a model down after a 404 so the next request skips it', async () => {
        const c = clock();
        const first = chainFor('report', {})[0].id;
        const seen = [];
        const callModelImpl = async ({ provider, model }) => {
            const id = `${provider}:${model}`;
            seen.push(id);
            if (id === first) { const e = new Error('model_not_found'); e.kind = 'not_found'; throw e; }
            return { text: 'ok' };
        };
        await runTask({ task: 'report', contents: 'a' }, { env: ALL_KEYS, callModelImpl, now: c.now });
        seen.length = 0;
        await runTask({ task: 'report', contents: 'b' }, { env: ALL_KEYS, callModelImpl, now: c.now });
        expect(seen[0]).not.toBe(first);
    });

    it('rejects a JSON task whose answer is not JSON and tries the next model', async () => {
        const c = clock();
        let n = 0;
        const callModelImpl = async () => { n += 1; return { text: n === 1 ? 'Sorry, I cannot.' : '{"items":[]}' }; };
        const out = await runTask({ task: 'author', contents: 'x' }, { env: ALL_KEYS, callModelImpl, now: c.now });
        expect(out.text).toBe('{"items":[]}');
        expect(out.tried[0].status).toBe('bad_output');
    });

    it('repairs single-backslash LaTeX and passes on clean JSON', async () => {
        const c = clock();
        // A sentence before the JSON and a lone backslash in \sqrt: invalid as sent.
        const callModelImpl = async () => ({ text: String.raw`Here you go: {"items":[{"q":"Find $\sqrt{2}$"}]}` });
        const out = await runTask({ task: 'author', contents: 'x' }, { env: ALL_KEYS, callModelImpl, now: c.now });
        expect(JSON.parse(out.text)).toEqual({ items: [{ q: 'Find $\\sqrt{2}$' }] });
        expect(out.fallbacks).toBe(0);
    });

    it('treats an answer cut off mid-way as bad output and asks the next model', async () => {
        const c = clock();
        let n = 0;
        const callModelImpl = async () => { n += 1; return { text: n === 1 ? '{"items":[{"q":"What is' : '{"items":[]}' }; };
        const out = await runTask({ task: 'verify', contents: 'x' }, { env: ALL_KEYS, callModelImpl, now: c.now });
        expect(out.text).toBe('{"items":[]}');
        expect(out.tried[0]).toMatchObject({ status: 'bad_output', error: expect.stringMatching(/cut off/) });
    });

    it('drops a listed model that answers "not found" from every chain until the catalog is checked again', async () => {
        const catalog = require('../src/services/ai/modelCatalog');
        const env = { GEMINI_API_KEY: 'k' };
        const ids = ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-3.1-pro-preview'];
        const fetchImpl = async () => ({ ok: true, json: async () => ({ models: ids.map((id) => ({ name: `models/${id}` })) }) });
        await catalog.refreshCatalog({ env, fetchImpl });
        expect(plan('author', { env }).map((e) => e.model)).toContain('gemini-3.1-pro-preview');

        const c = clock();
        const callModelImpl = async ({ model }) => {
            if (model === 'gemini-3.5-flash') { const e = new Error('slow'); e.kind = 'unavailable'; throw e; }
            if (model === 'gemini-3.1-pro-preview') { const e = new Error('This model is no longer available to new users'); e.kind = 'not_found'; throw e; }
            return { text: '{"items":[]}' };
        };
        await runTask({ task: 'author', contents: 'x' }, { env, callModelImpl, now: c.now });
        expect(catalog.isUnavailable('gemini', 'gemini-3.1-pro-preview')).toBe(true);
        expect(plan('author', { env }).map((e) => e.model)).not.toContain('gemini-3.1-pro-preview');

        await catalog.refreshCatalog({ env, fetchImpl });
        expect(catalog.isUnavailable('gemini', 'gemini-3.1-pro-preview')).toBe(false);
    });

    it('gives each admin model at most about 45% of the budget, so a stalled one leaves room for others', () => {
        for (const id of ['author', 'verify', 'vision', 'classify']) {
            expect(TASKS[id].perModelTimeoutMs / TASKS[id].budgetMs).toBeLessThanOrEqual(0.46);
        }
    });

    it('stops when the task budget is spent instead of walking the whole chain', async () => {
        const c = clock();
        let n = 0;
        const callModelImpl = async () => {
            n += 1;
            c.advance(TASKS.report.budgetMs);
            const e = new Error('model timeout'); e.kind = 'timeout'; throw e;
        };
        await expect(runTask({ task: 'report', contents: 'x' }, { env: ALL_KEYS, callModelImpl, now: c.now }))
            .rejects.toMatchObject({ reason: 'exhausted' });
        expect(n).toBe(1);
    });

    it('says unconfigured when no provider has a key', async () => {
        await expect(runTask({ task: 'report', contents: 'x' }, { env: {} })).rejects.toMatchObject({ reason: 'unconfigured' });
    });
});

describe('status', () => {
    it('marks a feature as running on backup when its first model is down', () => {
        const env = ALL_KEYS;
        const first = chainFor('report', env)[0].id;
        health.record(first, { ok: false, kind: 'not_found' });
        const s = status({ env, detailed: true });
        expect(s.tasks.report.state).toBe('backup');
        expect(s.tasks.report.chain[0].state).toBe('down');
        expect(s.providers.groq.configured).toBe(true);
    });

    it('marks slow when the primary model is over its tier line', () => {
        const env = ALL_KEYS;
        const first = chainFor('report', env)[0].id;
        for (let i = 0; i < 3; i++) health.record(first, { ok: true, latencyMs: 20_000 });
        expect(status({ env }).tasks.report.state).toBe('slow');
    });

    it('hides the model chain from learners', () => {
        const s = status({ env: ALL_KEYS });
        expect(s.tasks.report.chain).toBeUndefined();
        expect(s.providers).toBeUndefined();
    });

    it('is unconfigured with no keys', () => {
        expect(status({ env: {} }).tasks.report.state).toBe('unconfigured');
    });
});

describe('model catalog', () => {
    const catalog = require('../src/services/ai/modelCatalog');
    const reportFirst = chainFor('report', {})[0];

    const fakeFetch = (lists) => async (url) => {
        const hit = Object.entries(lists).find(([host]) => url.includes(host));
        if (!hit) return { ok: false, status: 500, json: async () => ({}) };
        const [, v] = hit;
        if (v === 401) return { ok: false, status: 401, json: async () => ({}) };
        if (url.includes('googleapis')) return { ok: true, json: async () => ({ models: v.map((id) => ({ name: `models/${id}` })) }) };
        return { ok: true, json: async () => ({ data: v.map((id) => ({ id })) }) };
    };

    beforeEach(() => catalog.resetCatalog());

    it('skips a model its provider no longer lists and reports it', async () => {
        const env = { GROQ_API_KEY: 'g', GEMINI_API_KEY: 'k' };
        const groqIds = chainFor('report', {}).filter((e) => e.provider === 'groq').map((e) => e.model).filter((m) => m !== reportFirst.model);
        await catalog.refreshCatalog({ env, fetchImpl: fakeFetch({ groq: groqIds, googleapis: ['gemini-2.5-flash-lite'] }) });
        expect(catalog.isListed('groq', reportFirst.model)).toBe(false);
        expect(plan('report', { env }).map((e) => e.id)).not.toContain(reportFirst.id);
        expect(catalog.missingModels(env)).toContain(reportFirst.id);
        const s = status({ env, detailed: true });
        expect(s.tasks.report.chain.find((c) => c.id === reportFirst.id).state).toBe('missing');
        expect(s.providers.groq.catalog.ok).toBe(true);
    });

    it('drops a provider whose key is rejected, and keeps models when the catalog is unreachable', async () => {
        const env = { GROQ_API_KEY: 'bad', OPENROUTER_API_KEY: 'o' };
        await catalog.refreshCatalog({ env, fetchImpl: fakeFetch({ groq: 401 }) });
        expect(catalog.summary().providers.groq).toMatchObject({ ok: false, error: 'API key rejected' });
        expect(plan('report', { env }).some((e) => e.provider === 'groq')).toBe(false);
        // OpenRouter answered 500: unknown, so its models stay in play.
        expect(catalog.isListed('openrouter', 'x')).toBeNull();
        // An exact id stays in play; a pick needs the list, so it stands for nothing.
        const exact = { ...env, AI_CHAIN_REPORT: 'openrouter:openai/gpt-oss-20b:free,openrouter:@pick:gpt-oss' };
        expect(plan('report', { env: exact }).map((e) => e.id)).toEqual(['openrouter:openai/gpt-oss-20b:free']);
    });
});

describe('model picks', () => {
    const catalog = require('../src/services/ai/modelCatalog');
    const env = { GROQ_API_KEY: 'g', OPENROUTER_API_KEY: 'o', GEMINI_API_KEY: 'k' };

    // OpenRouter-shaped list: pricing and input modalities per model.
    const orModel = (id, { price = '0', image = false } = {}) => ({
        id, pricing: { prompt: price, completion: price },
        architecture: { input_modalities: image ? ['text', 'image'] : ['text'] },
    });
    const lists = {
        groq: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'qwen/qwen3-32b', 'meta-llama/llama-4-maverick-17b-128e-instruct',
            'meta-llama/llama-guard-4-12b', 'whisper-large-v3'].map((id) => ({ id })),
        openrouter: [
            orModel('openai/gpt-oss-120b', { price: '0.0000001' }),
            orModel('openai/gpt-oss-120b:free'),
            orModel('deepseek/deepseek-r1-0528-qwen3-8b:free'),
            orModel('deepseek/deepseek-r1:free'),
            orModel('google/gemma-3-27b-it:free', { image: true }),
            orModel('mistralai/mistral-small-3.2-24b-instruct:free'),
        ],
        googleapis: ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.1-flash-lite',
            'gemini-3.1-pro-preview', 'gemini-3.1-pro-preview-customtools', 'gemini-2.5-flash-image'],
    };
    const fetchImpl = async (url) => {
        if (url.includes('googleapis')) return { ok: true, json: async () => ({ models: lists.googleapis.map((id) => ({ name: `models/${id}` })) }) };
        const key = url.includes('groq') ? 'groq' : 'openrouter';
        return { ok: true, json: async () => ({ data: lists[key] }) };
    };

    beforeEach(async () => {
        catalog.resetCatalog();
        await catalog.refreshCatalog({ env, fetchImpl });
    });

    it('takes the shortest listed id for each keyword, free ones only on OpenRouter', () => {
        expect(catalog.expandPick('openrouter', ['gpt-oss-120b', 'deepseek-r1'])).toEqual(['openai/gpt-oss-120b:free', 'deepseek/deepseek-r1:free']);
        expect(catalog.expandPick('gemini', ['gemini-3.1-pro'])).toEqual(['gemini-3.1-pro-preview']);
        expect(catalog.expandPick('groq', ['llama-3.3-70b', 'qwen3-32b', 'llama-4-maverick', 'kimi-k2'])).toEqual(['qwen/qwen3-32b', 'meta-llama/llama-4-maverick-17b-128e-instruct']);
    });

    it('never picks guard, speech or image-generation models', () => {
        expect(catalog.expandPick('groq', ['guard', 'whisper'])).toEqual([]);
        expect(catalog.expandPick('gemini', ['flash-image'])).toEqual([]);
    });

    it('picks only image-reading models for vision', () => {
        expect(catalog.expandPick('openrouter', ['gemma-3-27b', 'mistral-small'], { vision: true })).toEqual(['google/gemma-3-27b-it:free']);
        const vision = catalog.resolveChain('vision', env).map((e) => e.id);
        expect(vision).toContain('groq:meta-llama/llama-4-maverick-17b-128e-instruct');
        expect(vision.every((id) => !id.includes('qwen3-32b'))).toBe(true);
    });

    it('resolves every chain against the live lists, with no model listed as missing', () => {
        for (const id of TASK_IDS) {
            const chain = catalog.resolveChain(id, env);
            expect(chain.every((e) => !e.pick)).toBe(true);
            expect(new Set(chain.map((e) => e.id)).size).toBe(chain.length);
        }
        const author = plan('author', { env }).map((e) => e.id);
        expect(author[0]).toBe('groq:openai/gpt-oss-120b');
        expect(author).toContain('openrouter:openai/gpt-oss-120b:free');
        expect(author).toContain('gemini:gemini-3.1-pro-preview');
        expect(catalog.missingModels(env)).toEqual([]);
        expect(catalog.summary().providers.openrouter.free).toBe(5);
        expect(catalog.chains(env).explain).toEqual([
            'groq:openai/gpt-oss-120b',
            'groq:qwen/qwen3-32b', 'groq:meta-llama/llama-4-maverick-17b-128e-instruct',
            'openrouter:openai/gpt-oss-120b:free', 'openrouter:google/gemma-3-27b-it:free',
            'gemini:gemini-2.5-flash', 'gemini:gemini-2.5-flash-lite',
        ]);
    });

    it('a pick stands for nothing until its provider list has been read', () => {
        catalog.resetCatalog();
        expect(catalog.resolveChain('report', env).some((e) => e.via)).toBe(false);
        expect(plan('report', { env })[0].id).toBe('groq:openai/gpt-oss-20b');
    });
});

describe('model picks: wildcard', () => {
    const catalog = require('../src/services/ai/modelCatalog');
    const env = { GROQ_API_KEY: 'g', OPENROUTER_API_KEY: 'o' };
    const lists = {
        groq: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'openai/gpt-oss-safeguard-20b', 'groq/compound', 'allam-2-7b', 'newco/omni-72b-instruct'],
        openrouter: [
            { id: 'acme/tiny-8b:free' }, { id: 'acme/big-405b:free' }, { id: 'acme/mid-32b-a3b:free' },
            { id: 'acme/paid-1000b', pricing: { prompt: '0.001', completion: '0.002' } }, { id: 'acme/unnamed:free' },
        ],
    };
    const fetchImpl = async (url) => {
        const v = url.includes('groq') ? lists.groq.map((id) => ({ id })) : lists.openrouter;
        return { ok: true, json: async () => ({ data: v }) };
    };
    beforeEach(async () => {
        catalog.resetCatalog();
        await catalog.refreshCatalog({ env, fetchImpl });
    });

    it('reads the parameter count from a model name', () => {
        expect(catalog.sizeInName('qwen/qwen3-235b-a22b')).toBe(235);
        expect(catalog.sizeInName('openai/gpt-oss-120b')).toBe(120);
        expect(catalog.sizeInName('deepseek/deepseek-chat-v3.1')).toBe(0);
    });

    it('takes the largest free model of at least 24B when no named family is offered', () => {
        expect(catalog.expandPick('openrouter', ['llama-3.3-70b', '*'])).toEqual(['acme/big-405b:free']);
        expect(catalog.expandPick('openrouter', ['*', '*'])).toEqual(['acme/big-405b:free', 'acme/mid-32b-a3b:free']);
    });

    it('adds a model not already earlier in the chain', () => {
        const explain = catalog.resolveChain('explain', env).map((e) => e.id);
        expect(explain[0]).toBe('groq:openai/gpt-oss-120b');
        expect(explain).toContain('groq:newco/omni-72b-instruct');
        expect(explain.filter((id) => id === 'groq:openai/gpt-oss-120b')).toHaveLength(1);
        expect(explain).toContain('openrouter:acme/big-405b:free');
    });

    it('lists what each open-model provider offers, free only on OpenRouter', () => {
        expect(catalog.offered(env)).toEqual({
            groq: ['allam-2-7b', 'newco/omni-72b-instruct', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
            openrouter: ['acme/big-405b:free', 'acme/mid-32b-a3b:free', 'acme/tiny-8b:free', 'acme/unnamed:free'],
        });
    });
});


describe('model picks against the lists offered on 2026-10-13', () => {
    const catalog = require('../src/services/ai/modelCatalog');
    const env = { GROQ_API_KEY: 'g', OPENROUTER_API_KEY: 'o', GEMINI_API_KEY: 'k' };
    // From /healthz aiOffered after PR 152 (OpenRouter: the free ones).
    const groq = ['allam-2-7b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'whisper-large-v3', 'meta-llama/llama-guard-4-12b'];
    const openrouter = ['apodex/apodex-1.1-mini:free', 'cohere/north-mini-code:free', 'dots-studio/dots-3-note-preview:free',
        'google/gemma-4-26b-a4b-it:free', 'google/gemma-4-31b-it:free', 'liquid/lfm-2.5-2.6b:free',
        'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', 'nvidia/nemotron-3-super-120b-a12b:free',
        'nvidia/nemotron-3-ultra-550b-a55b:free', 'nvidia/nemotron-3.5-content-safety:free', 'nvidia/nemotron-3.5-lightning:free',
        'openrouter/free', 'poolside/laguna-s-2.1:free', 'thinkingmachines/inkling:free'];
    const gemini = ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.1-pro-preview', 'gemini-2.5-pro'];
    const fetchImpl = async (url) => {
        if (url.includes('googleapis')) return { ok: true, json: async () => ({ models: gemini.map((id) => ({ name: `models/${id}` })) }) };
        const ids = url.includes('groq') ? groq : openrouter;
        const image = (id) => /gemma-4/.test(id);
        return { ok: true, json: async () => ({ data: ids.map((id) => ({ id, architecture: { input_modalities: image(id) ? ['text', 'image'] : ['text'] } })) }) };
    };
    beforeEach(async () => {
        catalog.resetCatalog();
        await catalog.refreshCatalog({ env, fetchImpl });
    });

    it('gives every feature open-model backups before Gemini', () => {
        const c = catalog.chains(env);
        expect(c.report.slice(0, 4)).toEqual([
            'groq:openai/gpt-oss-20b', 'groq:qwen/qwen3.8-27b', 'groq:openai/gpt-oss-120b',
            'openrouter:nvidia/nemotron-3-super-120b-a12b:free',
        ]);
        expect(c.explain.slice(0, 4)).toEqual([
            'groq:openai/gpt-oss-120b', 'groq:qwen/qwen3.8-27b',
            'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter:nvidia/nemotron-3-super-120b-a12b:free',
        ]);
        expect(c.author.slice(0, 3)).toEqual([
            'groq:openai/gpt-oss-120b', 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
            'openrouter:nvidia/nemotron-3-super-120b-a12b:free',
        ]);
        expect(c.verify[0]).toBe('gemini:gemini-3.5-flash');
        expect(c.vision).toContain('openrouter:google/gemma-4-31b-it:free');
        expect(Object.values(c).flat().some((id) => /safety|guard|whisper|allam/.test(id))).toBe(false);
    });
});
