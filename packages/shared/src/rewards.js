// What a learner can wear on their profile, and the badge each piece needs. The server
// checks a pick against it and the app draws it (public/rewards). Looks only.
// An id is stored, so never reuse one. No `needs` means free for everyone.
'use strict';

const LEVELS = ['Copper', 'Silver', 'Gold', 'Superconductor']; // a badge's, lowest first
/** What a badge's level is called. The road's ten are its stops. */
const levelName = (badge, level) => (badge === 'road' ? `Stop ${level}` : LEVELS[level - 1]);
// Earned once, so they have no levels. The server's list says the same (services/badges.js).
const ONCE = ['placed', 'pass-mark', 'first-lesson', 'whole-topic', 'comeback', 'good-eye', 'first-spark', 'triple-point', 'full-marks', 'full-length', 'new-heights', 'early-bird', 'date-set'];
const needs = (badge, level = 1) => ({ badge, level });

const grown = (id, label, badge) => [1, 2, 3, 4].map((level) => ({ id: `${id}-${level}`, label, level, needs: needs(badge, level) }));
/** Around the picture. Eleven grow with their badge; ESAS gives a whole one at each of its levels. */
const FRAMES = [
    { id: 'sampaguita', label: 'Sampaguita' }, { id: 'brass', label: 'Brass' }, { id: 'chalk', label: 'Chalk line' },
    ...grown('mathematics', 'Mathematics', 'mathematics'),
    ...grown('electricity', 'Electricity', 'ee'),
    { id: 'chemistry', label: 'Chemistry', needs: needs('esas', 1) },
    { id: 'fluid-mechanics', label: 'Fluid mechanics', needs: needs('esas', 2) },
    { id: 'mechanics', label: 'Mechanics', needs: needs('esas', 3) },
    { id: 'thermodynamics', label: 'Thermodynamics', needs: needs('esas', 4) },
    ...grown('lantern', 'Lantern', 'days-in-a-row'),
    ...grown('laurel', 'Laurel', 'mock-boards'),
    ...grown('parol', 'Parol', 'battle-nights'),
    ...grown('comet', 'Comet', 'answers'),
    ...grown('bakunawa', 'Bakunawa', 'hard-ones'),
    ...grown('voyager', 'Voyager', 'explorer'),
    ...grown('library', 'Library', 'lessons'),
    ...grown('clockwork', 'Clockwork', 'focus'),
    ...grown('plume', 'Sarimanok plume', 'battles-won'),
    { id: 'origami', label: 'Origami', needs: needs('cards', 2) },
    { id: 'prism', label: 'Prism', needs: needs('triple-point') },
    { id: 'daybreak', label: 'Daybreak', needs: needs('early-bird') },
    { id: 'summit', label: 'Summit', needs: needs('road', 10) },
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
    { id: 'mayon', label: 'The perfect cone' },
    { id: 'jeepney', label: 'Last trip home', needs: needs('road', 4) },
    { id: 'paper-sky', label: 'Paper sky', needs: needs('cards') },
    { id: 'map-room', label: 'The map room', needs: needs('explorer') },
    { id: 'rain-window', label: 'A rainy afternoon', needs: needs('lessons') },
    { id: 'night-grid', label: 'City of a thousand lights', needs: needs('answers', 2) },
    { id: 'moon-eater', label: 'The moon-eater', needs: needs('hard-ones', 2) },
    { id: 'clock-hall', label: 'Inside the clock', needs: needs('focus', 2) },
    { id: 'proving-ground', label: 'The proving ground', needs: needs('battles-won', 2) },
    { id: 'reef', label: 'Under the reef', needs: needs('put-right', 3) },
    { id: 'spillway', label: 'The spillway', needs: needs('ee', 3) },
    { id: 'star-voyage', label: 'Sailing by the stars', needs: needs('explorer', 3) },
    { id: 'aurora-station', label: 'Aurora station', needs: needs('answers', 3) },
    { id: 'above-clouds', label: 'Above the clouds', needs: needs('road', 8) },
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
    { id: 'welder', label: 'Welder' },
    { id: 'cloudrat', label: 'Cloud rat with a match', needs: needs('first-spark') }, { id: 'maya', label: 'Maya', needs: needs('road', 2) },
    { id: 'clockkeeper', label: 'Clockkeeper', needs: needs('focus') }, { id: 'duelist', label: 'Duelist', needs: needs('battles-won') },
    { id: 'kalaw', label: 'Kalaw', needs: needs('early-bird') }, { id: 'paperfolder', label: 'Paper-folder', needs: needs('cards', 2) },
    { id: 'captain', label: 'Captain', needs: needs('explorer', 2) }, { id: 'librarian', label: 'Librarian', needs: needs('lessons', 2) },
    { id: 'bakunawa', label: 'Bakunawa hatchling', needs: needs('hard-ones', 2) }, { id: 'tamaraw', label: 'Tamaraw', needs: needs('road', 6) },
    { id: 'pangolin', label: 'Pangolin with a scroll', needs: needs('lessons', 3) }, { id: 'moonhood', label: 'Moon-chaser', needs: needs('hard-ones', 3) },
    { id: 'sarimanok', label: 'Sarimanok', needs: needs('battles-won', 3) },
];

// Every level of every badge brings something: tests/rewards.test.js on the server checks it.
/** Under the name. The first is everyone's until they pick. */
const TITLES = [
    { id: 'reviewee', label: 'Reviewee' },
    { id: 'future-engineer', label: 'Future engineer' }, { id: 'coffee', label: 'Powered by coffee' }, { id: 'one-step', label: 'One step at a time' },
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
    { id: 'first-light', label: 'A light in the dark', needs: needs('first-spark') },
    { id: 'opening-chapter', label: 'Opening chapter', needs: needs('first-lesson') },
    { id: 'on-the-clock', label: 'On the clock', needs: needs('date-set') },
    { id: 'starting-line', label: 'Knows where to start', needs: needs('placed') },
    { id: 'cover-to-cover', label: 'Cover to cover', needs: needs('whole-topic') },
    { id: 'passing-form', label: 'In passing form', needs: needs('pass-mark') },
    { id: 'full-hundred', label: 'The full hundred', needs: needs('full-length') },
    { id: 'personal-best', label: 'Personal best', needs: needs('new-heights') },
    { id: 'not-one-wrong', label: 'Not one wrong', needs: needs('full-marks') },
    { id: 'triple-point', label: 'At the triple point', needs: needs('triple-point') },
    { id: 'before-the-rooster', label: 'Up before the rooster', needs: needs('early-bird') },
    { id: 'sharp-eyed', label: 'Sharp-eyed', needs: needs('good-eye') },
    { id: 'page-turner', label: 'Page-turner', needs: needs('lessons') },
    { id: 'here-be-dragons', label: 'Here be dragons', needs: needs('hard-ones') },
    { id: 'cartographer', label: 'Cartographer of topics', needs: needs('explorer', 2) },
    { id: 'out-of-ink', label: 'Never out of ink', needs: needs('answers', 2) },
    { id: 'keeper-of-hours', label: 'Keeper of hours', needs: needs('focus', 2) },
    { id: 'undefeated', label: 'Undefeated, for now', needs: needs('battles-won', 2) },
    { id: 'first-to-submit', label: 'First to submit', needs: needs('assigned-sets', 2) },
    { id: 'three-legs', label: 'Steady on three legs', needs: needs('balanced-weeks', 2) },
    { id: 'formula-sheet', label: 'Walking formula sheet', needs: needs('cards', 3) },
    { id: 'fluent', label: 'Fluent in the syllabus', needs: needs('topics-mastered', 3) },
    { id: 'furniture', label: 'Part of the furniture', needs: needs('days-studied', 3) },
    { id: 'balanced', label: 'Perfectly balanced', needs: needs('balanced-weeks', 3) },
    { id: 'one-more', label: 'Always up for one more', needs: needs('battles', 3) },
    { id: 'night-regular', label: 'Lantern night regular', needs: needs('battle-nights', 3) },
    { id: 'reviewers-pride', label: 'The reviewer’s pride', needs: needs('assigned-sets', 3) },
    { id: 'by-heart', label: 'Knows them by heart', needs: needs('cards', 4) },
    { id: 'thirty-topics', label: 'Master of thirty topics', needs: needs('topics-mastered', 4) },
    { id: 'never-lopsided', label: 'Never lopsided', needs: needs('balanced-weeks', 4) },
    { id: 'sixty-sets', label: 'Sixty sets deep', needs: needs('assigned-sets', 4) },
    { id: 'fifty-rounds', label: 'Fifty rounds in', needs: needs('battles', 4) },
    { id: 'superconductor', label: 'Zero resistance', needs: needs('ee', 4) },
    { id: 'absolute-zero', label: 'Absolute zero', needs: needs('esas', 4) },
    { id: 'infinity', label: 'Approaching infinity', needs: needs('mathematics', 4) },
    { id: 'whole-map', label: 'Knows the whole map', needs: needs('explorer', 4) },
    { id: 'nothing-unfixed', label: 'Nothing left to mend', needs: needs('put-right', 4) },
    { id: 'hundred-mornings', label: 'A hundred mornings', needs: needs('days-studied', 4) },
    { id: 'light-never-out', label: 'The light never went out', needs: needs('days-in-a-row', 4) },
    { id: 'thirty-boards', label: 'Thirty boards deep', needs: needs('mock-boards', 4) },
    { id: 'ten-thousand', label: 'Ten thousand strong', needs: needs('answers', 4) },
    { id: 'moon-tamer', label: 'Tamer of the moon-eater', needs: needs('hard-ones', 4) },
    { id: 'lives-in-library', label: 'Lives in the library', needs: needs('lessons', 4) },
    // Along the road.
    { id: 'on-the-road', label: 'On the road', needs: needs('road') },
    { id: 'over-the-bridge', label: 'Over the footbridge', needs: needs('road', 3) },
    { id: 'past-the-harbour', label: 'Past the harbour', needs: needs('road', 5) },
    { id: 'eyes-on-the-summit', label: 'Eyes on the summit', needs: needs('road', 7) },
    { id: 'one-ridge-to-go', label: 'One ridge to go', needs: needs('road', 9) },
    { id: 'summiteer', label: 'Summiteer', needs: needs('road', 10) },
    // With a badge only a reviewer gives.
    { id: 'top-of-class', label: 'Top of the class', needs: needs('given-top') },
    { id: 'helping-hand', label: 'Helping hand', needs: needs('given-helper') },
    { id: 'most-improved', label: 'Most improved', needs: needs('given-improved') },
    { id: 'never-absent', label: 'Never absent', needs: needs('given-attendance') },
    { id: 'night-champion', label: 'Night champion', needs: needs('given-champion') },
    { id: 'ree', label: 'Registered Electrical Engineer', needs: needs('given-passer') },
];

/** The metal of the plate a title sits on (public/rewards/plates); null for a free one. */
function plateOf({ needs: n } = {}) {
    if (!n) return null;
    if (n.badge.startsWith('given-')) return 'rose';
    if (n.badge === 'road') return 'road';
    return ONCE.includes(n.badge) ? 'jade' : LEVELS[n.level - 1].toLowerCase();
}

const SHOWN_MAX = 5; // badges on display

const LISTS = { frame: FRAMES, banner: BANNERS, title: TITLES };
const offered = (list, id) => list.some((x) => x.id === id);
const isArt = (avatar) => /^art:/.test(avatar || '') && offered(ART, avatar.slice(4));
const isPick = (kind, id) => offered(LISTS[kind], id);

/** The badges a change of look needs, [{ badge, level }]; a free pick needs none. */
function badgesNeeded({ avatar, frame, banner, title, shownBadges }) {
    const picks = [isArt(avatar) && ART.find((x) => x.id === avatar.slice(4)), ...Object.entries({ frame, banner, title }).map(([kind, id]) => id && LISTS[kind].find((x) => x.id === id))];
    return [...picks.map((x) => x && x.needs).filter(Boolean), ...(shownBadges || []).map((id) => needs(id))];
}

module.exports = { LEVELS, levelName, ONCE, plateOf, FRAMES, BANNERS, startingBanner, ART, TITLES, SHOWN_MAX, isArt, isPick, badgesNeeded };
