// A deploy stops the old server while saves are running. On 2026-12-27 one was
// cut off two seconds after its key was reserved: the row stayed IN_FLIGHT, so
// every retry got 409 for five minutes and the phone showed a sync error.
import { describe, it, expect } from 'vitest';
import { EventEmitter } from 'node:events';

const { startWork, countRequest, whenIdle } = require('../src/utils/openWork');
const idempotency = require('../src/middlewares/idempotency');

const soon = (ms) => new Promise((r) => setTimeout(r, ms));

describe('openWork: what the server finishes before it stops', () => {
    it('is idle at once with nothing running', async () => {
        expect(await whenIdle(1000)).toBe(true);
    });

    it('waits for the running work, and a piece finished twice counts once', async () => {
        const a = startWork();
        const b = startWork();
        let idle = false;
        const waiting = whenIdle(1000).then((ok) => { idle = ok; });
        a(); a();
        await soon(5);
        expect(idle).toBe(false);
        b();
        await waiting;
        expect(idle).toBe(true);
    });

    it('gives up after the time limit, so a stuck request cannot hold the restart', async () => {
        const done = startWork();
        expect(await whenIdle(10)).toBe(false);
        done();
    });

    it('a request counts until its response closes', async () => {
        const res = new EventEmitter();
        let passed = false;
        countRequest({}, res, () => { passed = true; });
        expect(passed).toBe(true);
        expect(await whenIdle(5)).toBe(false);
        res.emit('close');
        expect(await whenIdle(5)).toBe(true);
    });

    it('a save counts until its record is written, even after the phone hung up', async () => {
        let written;
        const store = {
            claim: async () => ({ claimed: true }),
            complete: () => new Promise((r) => { written = r; }),
            release: async () => {},
            sweep: async () => {},
        };
        const req = { headers: { 'idempotency-key': 'k' }, user: { id: 'u' }, method: 'POST', originalUrl: '/x' };
        const res = Object.assign(new EventEmitter(), { statusCode: 200, set() {}, status() { return this; }, json() { return this; } });
        await idempotency({ store })(req, res, () => {});
        res.emit('close');
        expect(await whenIdle(5)).toBe(false);
        res.json({ ok: true });
        expect(await whenIdle(5)).toBe(false);
        written();
        expect(await whenIdle(50)).toBe(true);
    });
});
