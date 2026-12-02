import { describe, it, expect } from 'vitest';

// A body over express.json's limit gets a 413 that says what to do about it.
const { tooLargeMessage } = require('../src/utils/tooLarge');

describe('tooLargeMessage', () => {
    it('tells an admin to split a module pack that is too large', () => {
        expect(tooLargeMessage('/api/admin/assigned-exams/import-pack')).toBe('That pack is too large to send at once (over 2 MB). Split it into two packs.');
    });

    it('keeps the image advice for every other upload', () => {
        expect(tooLargeMessage('/api/questions/extract')).toBe('That upload is too large. Send fewer or smaller images.');
    });
});
