// Personal links: the CELE tracker's "Useful links" sheet, for the REE board. A
// link is a resource of the learner's own: a Drive folder, a video, a flashcard
// deck, a Google Form quiz, filed by subject and pinned when it's a favourite.
//
// Display only: it never reaches θ, readiness, the forecast, the rankings or
// the study plan. The rules live here because the client checks a change before
// it goes into the offline queue.

'use strict';

const LINK_SUBJECTS = ['Mathematics', 'ESAS', 'EE', 'ALL'];

const USER_LINK_LIMITS = Object.freeze({
    title: 80,
    url: 2048,
    note: 500,
    topicId: 64,
    perUser: 300,
});

const text = (v) => (typeof v === 'string' ? v.trim() : '');

/** A link's address, if it is a web address (http or https); else null. */
function linkUrl(value) {
    const raw = text(value);
    if (!raw || raw.length > USER_LINK_LIMITS.url) return null;
    try {
        const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
    } catch {
        return null;
    }
}

/** Field errors for a link, as { field: message }; empty when valid. */
function userLinkErrors(entry) {
    const e = entry || {};
    const errors = {};
    const title = text(e.title);
    if (!title) errors.title = 'Give it a name.';
    else if (title.length > USER_LINK_LIMITS.title) errors.title = `Keep it under ${USER_LINK_LIMITS.title} characters.`;
    if (!linkUrl(e.url)) errors.url = 'Paste a web address (http or https).';
    if (!LINK_SUBJECTS.includes(e.subject)) errors.subject = 'Pick a subject.';
    if (e.topicId != null && e.topicId !== '' && (typeof e.topicId !== 'string' || e.topicId.length > USER_LINK_LIMITS.topicId)) errors.topicId = 'Pick a topic from the list.';
    if (text(e.note).length > USER_LINK_LIMITS.note) errors.note = `Keep notes under ${USER_LINK_LIMITS.note} characters.`;
    return errors;
}

/** What a link points at, from its host: 'quiz' | 'drive' | 'video' | 'flashcards' | 'link'. */
function linkKind(value) {
    const href = linkUrl(value);
    if (!href) return 'link';
    const { hostname, pathname } = new URL(href);
    const host = hostname.replace(/^www\./, '');
    if (host === 'forms.gle' || (host === 'docs.google.com' && pathname.startsWith('/forms'))) return 'quiz';
    if (host === 'drive.google.com' || host === 'docs.google.com') return 'drive';
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') return 'video';
    if (host === 'quizlet.com' || host === 'flashcards.world' || host === 'ankiweb.net' || host.endsWith('.quizlet.com')) return 'flashcards';
    return 'link';
}

module.exports = {
    USER_LINK_LIMITS,
    userLinkErrors,
    linkUrl,
    linkKind,
};
