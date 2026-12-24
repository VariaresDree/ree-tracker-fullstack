// src/services/librarySummary.js
//
// The Library's front page: one fact for each section and the newest handouts, each
// counted as its own screen counts it. Counts and names, never contents.
'use strict';

const prisma = require('../config/db');
const { forLearner } = require('./handoutVisibility');
const { LEARNER_CARD_WHERE } = require('./referenceCardView');

const NEWEST = 20;

/** Pure: subtopics read and to read, as @ree/shared mergeSubtopics and Library › Lessons count them. */
function lessonProgress(subtopics, mine) {
    const byId = new Map(mine.map((m) => [m.id, m]));
    const rows = [
        ...subtopics.map((s) => ({ mine: byId.get(s.id), retired: s.active === false })).filter((r) => !r.retired || r.mine?.done).map((r) => r.mine || {}),
        ...mine.filter((m) => !m.subtopicId && m.name),
    ].filter((m) => !m.hidden);
    return { read: rows.filter((m) => m.done).length, total: rows.length };
}

async function librarySummary(userId, now = new Date()) {
    const [folders, materials, subtopics, mine, cardsDue, notes, bookmarks] = await Promise.all([
        prisma.folder.findMany({ select: { id: true, parentId: true, hidden: true }, take: 2000, orderBy: { name: 'asc' } }),
        prisma.material.findMany({ select: { id: true, name: true, type: true, url: true, folderId: true, hidden: true, createdAt: true }, take: 2000, orderBy: { createdAt: 'desc' } }),
        // A retired topic isn't listed in Lessons, so its subtopics aren't counted.
        prisma.syllabusSubtopic.findMany({ where: { topic: { active: true } }, select: { id: true, active: true } }),
        prisma.userSubtopic.findMany({ where: { userId, topic: { active: true } }, select: { id: true, subtopicId: true, name: true, hidden: true, done: true } }),
        prisma.cardReview.count({ where: { userId, nextReviewDate: { lte: now }, card: LEARNER_CARD_WHERE } }),
        prisma.userNote.count({ where: { userId } }),
        prisma.bookmark.count({ where: { userId } }),
    ]);
    // What the admin hid isn't counted or named, for an admin either: this is the learner's Library.
    const shown = forLearner({ folders, materials }).materials;
    return {
        handouts: {
            total: shown.length,
            // A website opens in the browser, so its address comes with it.
            newest: shown.slice(0, NEWEST).map(({ id, name, type, url, createdAt }) => ({ id, name, type, createdAt, ...(type === 'link' ? { url } : {}) })),
        },
        lessons: lessonProgress(subtopics, mine),
        cardsDue, notes, bookmarks,
    };
}

module.exports = { librarySummary, lessonProgress };
