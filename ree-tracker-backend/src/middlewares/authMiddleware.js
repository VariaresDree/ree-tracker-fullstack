// src/middlewares/authMiddleware.js
const { getAuth } = require('firebase-admin/auth');
const prisma = require('../config/db');
const logger = require('../utils/logger');
const { limitUser } = require('./userRateLimit');
const { noteSeen } = require('../services/presence');

// First-write bootstrap: the very first time we see a Firebase UID we make
// sure a matching User row exists in Postgres so downstream upserts /
// foreign-key writes (telemetry, leaderboard, etc.) don't fail with P2025.
// Keep an in-memory cache of UIDs we've already verified so we don't hit
// the DB on every authenticated request.
const ensuredUsers = new Set();

async function ensureUserExists(decoded) {
    if (ensuredUsers.has(decoded.uid)) return;
    try {
        await prisma.user.upsert({
            where: { id: decoded.uid },
            update: { lastActive: new Date() },
            create: {
                id: decoded.uid,
                email: decoded.email || null,
                displayName: decoded.name || (decoded.email ? decoded.email.split('@')[0] : null),
                photoURL: decoded.picture || null,
                lastActive: new Date(),
            },
        });
        ensuredUsers.add(decoded.uid);
    } catch (err) {
        // Don't block the request if the upsert fails — the per-route handler
        // will surface the real error. Just log it for diagnosis.
        logger.warn('user-ensure upsert failed', { uid: decoded.uid, error: err.message });
    }
}

module.exports = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            logger.warn('Missing or malformed auth token', { route: req.originalUrl });
            return res.status(401).json({ error: 'No authentication token provided.' });
        }

        const token = authHeader.split('Bearer ')[1];

        const decodedToken = await getAuth().verifyIdToken(token);

        req.user = {
            id: decodedToken.uid,
            email: decodedToken.email || null,
            name: decodedToken.name || null,
            picture: decodedToken.picture || null,
        };

        // Fire-and-await — first call per UID hits the DB, subsequent calls
        // are O(1) Set lookups. ~1ms amortized cost.
        await ensureUserExists(decodedToken);
        // Presence: not awaited, at most one write a minute per learner.
        // Skipped under test, like the per-user rate limiter, so route tests
        // never reach for a database (presence.test.js covers noteSeen).
        if (process.env.NODE_ENV !== 'test') noteSeen(decodedToken.uid);
    } catch (error) {
        // Tokens last an hour and the client retries once with a fresh one, so
        // expiry is routine. Only error-level lines reach Admin › App health.
        const level = error.code === 'auth/id-token-expired' ? 'warn' : 'error';
        logger[level]('Auth verification failed', { path: req.originalUrl, error: error.message });
        return res.status(401).json({ error: 'Unauthorized: Session expired or invalid. Token refresh required.' });
    }
    // Outside the try: an error further down the chain is the route's to
    // report, not a failed sign-in. The learner's own request budget.
    return limitUser(req, res, next);
};

module.exports.ensuredUsers = ensuredUsers;
// The battle socket's auth uses it too: a socket join can be someone's first
// request, and the battle's rows reference User.
module.exports.ensureUserExists = ensureUserExists;
