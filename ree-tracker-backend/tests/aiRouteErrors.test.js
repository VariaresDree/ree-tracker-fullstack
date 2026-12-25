// "AI generation exhausted its chain", 238 times in Admin › App health, said neither
// which feature failed nor why. App health groups on the message and `error`, so both
// belong there, and must not vary from one failure to the next.
import { describe, it, expect, vi, afterEach } from 'vitest';

const aiRouter = require('../src/services/ai/aiRouter');
const { AiUnavailableError } = aiRouter;
const runTask = vi.fn();
aiRouter.runTask = runTask; // before the route takes it
const logger = require('../src/utils/logger');
const router = require('../src/routes/aiRoutes');

const generate = router.stack.find((l) => l.route?.path === '/generate').route.stack.at(-1).handle;

afterEach(() => vi.restoreAllMocks());

describe('POST /api/ai/generate, when every model fails', () => {
    it('names the feature and the kinds of failure, each once', async () => {
        const error = vi.spyOn(logger, 'error').mockImplementation(() => logger);
        const tried = ['timeout', 'rate_limited', 'rate_limited'].map((status, i) => ({ model: `m${i}`, status, latencyMs: 100 + i }));
        runTask.mockRejectedValue(new AiUnavailableError('all failed', tried, 'exhausted'));
        const res = { status: vi.fn(() => res), json: vi.fn(() => res) };
        await generate({ body: { task: 'explain', contents: [] }, user: { id: 'u1' } }, res);

        expect(res.status).toHaveBeenCalledWith(502);
        expect(error).toHaveBeenCalledWith('AI generation exhausted its chain', { error: 'explain (rate_limited, timeout)', tried });
    });
});
