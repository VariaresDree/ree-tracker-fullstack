import { describe, it, expect, afterAll } from 'vitest';

// A picture's bytes come back from Postgres exactly as they went in, and
// saving the same one again changes nothing.

const prisma = require('../../src/config/db');
const { readFigure } = require('../../src/utils/figures');
const { saveFigures, getFigure } = require('../../src/services/figures');
const pictures = require('../helpers/pictures');

const figure = readFigure(pictures.webp);

afterAll(async () => {
    await prisma.figure.deleteMany({ where: { id: figure.id } });
    await prisma.$disconnect();
});

describe('the Figure table', () => {
    it('keeps the bytes, once', async () => {
        expect((await saveFigures([figure])).count).toBe(1);
        expect((await saveFigures([figure])).count).toBe(0);
        const row = await getFigure(figure.id);
        expect(row.mime).toBe('image/webp');
        expect(Buffer.compare(Buffer.from(row.bytes), figure.bytes)).toBe(0);
    });
});
