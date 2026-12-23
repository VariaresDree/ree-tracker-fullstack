// A learner's profile: what the app offers and the server takes.
'use strict';

const BIO_MAX = 160;
const SCHOOL_MAX = 80;

// The initial's colours (components/Avatar.jsx has each one's gradient).
const AVATAR_TINTS = ['violet', 'blue', 'teal', 'green', 'amber', 'orange', 'rose', 'slate'];

// Drawn for the app: public/avatars/<id>.svg. An id is stored, so never reuse one.
const AVATAR_PICTURES = [
    ['bulb', 'Light bulb'], ['bolt', 'Lightning bolt'], ['battery', 'Battery'], ['plug', 'Plug'],
    ['motor', 'Motor'], ['transformer', 'Transformer'], ['tower', 'Transmission tower'], ['wind', 'Wind turbine'],
    ['solar', 'Solar panel'], ['meter', 'Multimeter'], ['wave', 'Sine wave'], ['circuit', 'Circuit'],
    ['gear', 'Gear'], ['atom', 'Atom'], ['calculator', 'Calculator'], ['book', 'Book'],
    ['engineer', 'Engineer in a hard hat'], ['engineer-two', 'Engineer with long hair'], ['robot', 'Robot'], ['owl', 'Owl'],
    ['cat', 'Cat'], ['carabao', 'Carabao'], ['tarsier', 'Tarsier'], ['eagle', 'Eagle'],
].map(([id, label]) => ({ id, label }));

const OFFERED = new Set([...AVATAR_PICTURES.map((p) => `pic:${p.id}`), ...AVATAR_TINTS.map((t) => `tint:${t}`)]);
const isAvatar = (value) => OFFERED.has(value);

/** Text on one line: no line breaks, control or direction-changing characters, or runs of spaces. (U+200D stays: it joins emoji.) */
const oneLine = (value) => String(value ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
    .replace(/[\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

module.exports = { BIO_MAX, SCHOOL_MAX, AVATAR_TINTS, AVATAR_PICTURES, isAvatar, oneLine };
