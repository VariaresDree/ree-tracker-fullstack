import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// server.js starts listening when it is loaded, so the order it sets things up
// in is read from its source.
const src = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const at = (text) => {
    const i = src.indexOf(text);
    expect(i, text).toBeGreaterThan(-1);
    return i;
};

describe('server.js set-up order', () => {
    it('serves uploaded files without counting them against the address limit', () => {
        expect(at("app.use('/uploads'")).toBeLessThan(at('app.use(globalLimiter)'));
    });

    it('limits requests by address before reading their bodies', () => {
        expect(at('app.use(globalLimiter)')).toBeLessThan(at('app.use(express.json('));
    });
});
