import { describe, it, expect } from 'vitest';

const { gate } = require('../src/utils/gate');

describe('gate', () => {
    it('runs so many at a time, in order, and a failure lets the next one in', async () => {
        const only2 = gate(2);
        let [now, most] = [0, 0];
        const order = [];
        const job = (n) => only2(async () => {
            now += 1; most = Math.max(most, now); order.push(n);
            await new Promise((r) => { setTimeout(r, 2); });
            now -= 1;
            if (n === 1) throw new Error('one');
            return n;
        });
        const done = await Promise.allSettled([0, 1, 2, 3, 4].map(job));
        expect(done.map((d) => d.value ?? d.reason.message)).toEqual([0, 'one', 2, 3, 4]);
        expect(order).toEqual([0, 1, 2, 3, 4]);
        expect(most).toBe(2);
    });
});
