// What a learner can wear on their profile, and the badge each piece needs. The server
// checks a pick against it and the app draws it (public/rewards). Looks only.
// An id is stored, so never reuse one. No `needs` means free for everyone.
'use strict';

const LEVELS = ['Copper', 'Silver', 'Gold', 'Superconductor']; // a badge's, lowest first
const needs = (badge, level = 1) => ({ badge, level });

const grown = (id, label, badge) => [1, 2, 3, 4].map((level) => ({ id: `${id}-${level}`, label, level, needs: needs(badge, level) }));
/** Around the picture. Five grow with their badge; ESAS gives a whole one at each of its levels. */
const FRAMES = [
    ...grown('mathematics', 'Mathematics', 'mathematics'),
    ...grown('electricity', 'Electricity', 'ee'),
    { id: 'chemistry', label: 'Chemistry', needs: needs('esas', 1) },
    { id: 'fluid-mechanics', label: 'Fluid mechanics', needs: needs('esas', 2) },
    { id: 'mechanics', label: 'Mechanics', needs: needs('esas', 3) },
    { id: 'thermodynamics', label: 'Thermodynamics', needs: needs('esas', 4) },
    ...grown('lantern', 'Lantern', 'days-in-a-row'),
    ...grown('laurel', 'Laurel', 'mock-boards'),
    ...grown('parol', 'Parol', 'battle-nights'),
];

/** Behind the profile and on the Leaderboard. Those with no `needs` are everyone's. */
const BANNERS = [
    { id: 'grid', label: 'Grid' }, { id: 'waves', label: 'Waves' }, { id: 'circuit', label: 'Circuit' }, { id: 'stars', label: 'Stars' },
    { id: 'windmills', label: 'Wind on the shore' }, { id: 'bridge', label: 'The long bridge' }, { id: 'chalkboard', label: 'Left on the board' }, { id: 'field-lines', label: 'Field lines' },
    { id: 'terraces', label: 'Morning on the terraces', needs: needs('days-studied') },
    { id: 'floating-laboratory', label: 'The floating laboratory', needs: needs('esas') },
    { id: 'observatory', label: 'The observatory', needs: needs('mathematics', 2) },
    { id: 'lantern-night', label: 'Lantern night', needs: needs('battle-nights') },
    { id: 'night-library', label: 'The library at night', needs: needs('assigned-sets') },
    { id: 'glass-garden', label: 'The glass garden', needs: needs('topics-mastered') },
    { id: 'forge-valley', label: 'The forge valley', needs: needs('days-in-a-row', 2) },
    { id: 'storm-towers', label: 'Storm over the line', needs: needs('ee', 2) },
    { id: 'breakwater', label: 'The breakwater', needs: needs('esas', 2) },
    { id: 'clockwork-orchard', label: 'The clockwork orchard', needs: needs('esas', 3) },
];

// Until someone picks a banner, their id gives them one of these, the same everywhere, so a list
// isn't one picture over and over. Adding or moving one here changes whose is whose.
const STARTERS = ['grid', 'waves', 'circuit', 'stars', 'windmills', 'bridge', 'chalkboard', 'field-lines'];
const startingBanner = (uid) => STARTERS[[...String(uid ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % STARTERS.length];

/** Pictures drawn in the rewards' style: `art:<id>` in User.avatar, beside the plain ones (profile.js). */
const ART = [
    { id: 'mathematics', label: 'Stargazer' }, { id: 'chemistry', label: 'Alchemist' }, { id: 'mechanics', label: 'Machinist' },
    { id: 'surveyor', label: 'Surveyor' }, { id: 'programmer', label: 'Programmer' },
    { id: 'tarsier', label: 'Tarsier with a book' }, { id: 'carabao', label: 'Carabao calf' }, { id: 'puspin', label: 'Workshop cat' }, { id: 'aspin', label: 'Site dog' },
    { id: 'electricity', label: 'Stormcaller', needs: needs('ee') }, { id: 'thermodynamics', label: 'Firekeeper', needs: needs('esas') },
    { id: 'fluid-mechanics', label: 'Navigator', needs: needs('put-right') }, { id: 'eagle', label: 'Young eagle', needs: needs('mock-boards') },
    { id: 'robot', label: 'Workbench robot', needs: needs('battles') }, { id: 'pawikan', label: 'Pawikan hatchling', needs: needs('days-studied', 2) },
    { id: 'lineworker', label: 'Lineworker', needs: needs('ee', 2) }, { id: 'butanding', label: 'Butanding', needs: needs('esas', 2) },
    { id: 'professor', label: 'Professor', needs: needs('topics-mastered', 2) },
];

/** Under the name. The first is everyone's until they pick. */
const TITLES = [
    { id: 'reviewee', label: 'Reviewee' },
    { id: 'circuit-solver', label: 'Circuit solver', needs: needs('ee') },
    { id: 'two-reservoirs', label: 'Between two reservoirs', needs: needs('esas') },
    { id: 'spiral-keeper', label: 'Keeper of the spiral', needs: needs('mathematics', 2) },
    { id: 'newtons-gardener', label: 'Newton’s gardener', needs: needs('topics-mastered') },
    { id: 'mender', label: 'Mender of mistakes', needs: needs('put-right', 2) },
    { id: 'regular', label: 'One of the regulars', needs: needs('days-studied', 2) },
    { id: 'steady-flame', label: 'Steady flame', needs: needs('days-in-a-row', 2) },
    { id: 'all-rounder', label: 'All-rounder', needs: needs('balanced-weeks') },
    { id: 'board-tested', label: 'Board-tested', needs: needs('mock-boards', 2) },
    { id: 'sparring-partner', label: 'Sparring partner', needs: needs('battles', 2) },
    { id: 'lantern-bearer', label: 'Lantern bearer', needs: needs('battle-nights') },
    { id: 'back-again', label: 'Back again', needs: needs('comeback') },
    // With a badge only a reviewer gives.
    { id: 'night-champion', label: 'Night champion', needs: needs('given-champion') },
    { id: 'ree', label: 'Registered Electrical Engineer', needs: needs('given-passer') },
];

const SHOWN_MAX = 3; // badges on display

const LISTS = { frame: FRAMES, banner: BANNERS, title: TITLES };
const offered = (list, id) => list.some((x) => x.id === id);
const isArt = (avatar) => /^art:/.test(avatar || '') && offered(ART, avatar.slice(4));
const isPick = (kind, id) => offered(LISTS[kind], id);

/** The badges a change of look needs, [{ badge, level }]; a free pick needs none. */
function badgesNeeded({ avatar, frame, banner, title, shownBadges }) {
    const picks = [isArt(avatar) && ART.find((x) => x.id === avatar.slice(4)), ...Object.entries({ frame, banner, title }).map(([kind, id]) => id && LISTS[kind].find((x) => x.id === id))];
    return [...picks.map((x) => x && x.needs).filter(Boolean), ...(shownBadges || []).map((id) => needs(id))];
}

module.exports = { LEVELS, FRAMES, BANNERS, startingBanner, ART, TITLES, SHOWN_MAX, isArt, isPick, badgesNeeded };
