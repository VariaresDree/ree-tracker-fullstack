// The pictures questions show (utils/figures.js reads them; the Figure table
// keeps them).
// shortcut: pictures live in the database, and one no question uses any more
// stays; fine to a few thousand at 20-60 KB each. Past about 100 MB, move the
// bytes to services/storage.js's S3 driver: the addresses can stay the same.
'use strict';

const prisma = require('../config/db');

/** Save pictures; one already there is left as it is. */
const saveFigures = (figures, client = prisma) => client.figure.createMany({
    data: figures.map(({ id, mime, bytes, width, height }) => ({ id, mime, bytes, width, height })),
    skipDuplicates: true,
});

const getFigure = (id) => prisma.figure.findUnique({ where: { id }, select: { mime: true, bytes: true } });

module.exports = { saveFigures, getFigure };
