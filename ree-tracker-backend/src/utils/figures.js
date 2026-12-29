// Pictures in questions, the parts that need no database: reading a picture's
// kind and size from its bytes, and putting a module pack's pictures into its
// text. scripts/check-module-pack.js runs these too.
'use strict';

const { createHash } = require('crypto');
const { MD_IMAGE, parseFigurePath, figureMarkdown, cleanAlt } = require('@ree/shared/figures');

const MAX_FIGURE_BYTES = 300 * 1024;
const MAX_EDGE = 4000;
const EXT = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' };

function jpegSize(b) {
    let at = 2;
    while (at + 9 < b.length) {
        if (b[at] !== 0xff) return null;
        const marker = b[at + 1];
        if (marker === 0xff) { at += 1; continue; }
        // A frame header (SOF0-15, less DHT, JPG and DAC): height, then width.
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: b.readUInt16BE(at + 5), width: b.readUInt16BE(at + 7) };
        at += 2 + b.readUInt16BE(at + 2);
    }
    return null;
}

function webpSize(b) {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') { const n = b.readUInt32LE(21); return { width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 }; }
    if (kind === 'VP8X') return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
    return null;
}

/** { mime, width, height } read from the bytes, never from what the sender says; null when it isn't a PNG, WebP or JPEG. */
function imageInfo(b) {
    if (b.length < 30) return null;
    if (b.readUInt32BE(0) === 0x89504e47) return { mime: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') { const s = webpSize(b); return s && { mime: 'image/webp', ...s }; }
    if (b.readUInt16BE(0) === 0xffd8) { const s = jpegSize(b); return s && { mime: 'image/jpeg', ...s }; }
    return null;
}

/** A picture sent as base64, ready to save: { id, mime, bytes, width, height, path }, or { error }. */
function readFigure(data) {
    const bytes = Buffer.from(String(data || '').replace(/^data:[^,]*,/, ''), 'base64');
    const info = imageInfo(bytes);
    if (!info || !info.width || !info.height) return { error: "isn't a PNG, WebP or JPEG picture" };
    if (bytes.length > MAX_FIGURE_BYTES) return { error: `is too large (${Math.round(bytes.length / 1024)} KB; the limit is ${MAX_FIGURE_BYTES / 1024} KB)` };
    if (Math.max(info.width, info.height) > MAX_EDGE) return { error: `is too large (${info.width} by ${info.height}; the limit is ${MAX_EDGE} a side)` };
    const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
    return { id, ...info, bytes, path: `/figures/${id}-${info.width}x${info.height}.${EXT[info.mime]}` };
}

/**
 * Pure: a pack with each ![…](figure:name) pointing at its picture's address.
 * `files` are the pictures to save, `linked` the addresses already in the text
 * (id → item) for the server to look up.
 */
function placeFigures(pack) {
    const problems = [];
    const warnings = [];
    const linked = new Map();
    const files = new Map();
    const read = new Map();
    for (const [name, data] of Object.entries(pack.figures || {})) {
        const figure = readFigure(data);
        if (figure.error) problems.push(`Picture "${name}" ${figure.error}.`);
        read.set(name, figure);
    }
    const used = new Set();
    const place = (ref) => (text) => text.replace(MD_IMAGE, (whole, alt, src) => {
        if (!cleanAlt(alt)) problems.push(`Item ${ref}: a picture needs a description, as in ![Series RL circuit](figure:name).`);
        const ours = parseFigurePath(src);
        if (ours) { linked.set(ours.id, ref); return whole; }
        const name = /^figure:(.+)$/.exec(src)?.[1];
        if (!name) { problems.push(`Item ${ref}: the picture "${src.slice(0, 80)}" is a link. Put the picture in the pack's figures.`); return whole; }
        const figure = read.get(name);
        if (!figure) { problems.push(`Item ${ref}: the pack has no picture named "${name}".`); return whole; }
        used.add(name);
        if (figure.error) return whole;
        files.set(figure.id, figure);
        return figureMarkdown(alt, figure.path);
    });
    const questions = pack.questions.map((q) => {
        if (![q.text, q.answer, q.explanation, ...q.options].some((s) => s.includes('!['))) return q;
        const fix = place(q.ref);
        return { ...q, text: fix(q.text), options: q.options.map(fix), answer: fix(q.answer), explanation: fix(q.explanation) };
    });
    for (const name of read.keys()) if (!used.has(name)) warnings.push(`Picture "${name}" is in no item, so it's left out.`);
    return { pack: { ...pack, questions }, files: [...files.values()], linked, problems, warnings };
}

/**
 * Pure: a corrected question with each picture typed into it (a data: address, as
 * the review screen shows it) kept as one of ours. `files` are the pictures to
 * save; `bad` when one can't be read or has no description.
 */
function placeTypedFigures(item) {
    const files = [];
    let bad = false;
    const fix = (text) => (typeof text === 'string' && text.includes('](data:') ? text.replace(MD_IMAGE, (whole, alt, src) => {
        if (!src.startsWith('data:')) return whole;
        const figure = readFigure(src);
        if (figure.error || !cleanAlt(alt)) { bad = true; return whole; }
        files.push(figure);
        return figureMarkdown(alt, figure.path);
    }) : text);
    return { item: { ...item, text: fix(item.text), options: item.options.map(fix), answer: fix(item.answer), fixedExplanation: fix(item.fixedExplanation) }, files, bad };
}

module.exports = { MAX_FIGURE_BYTES, imageInfo, readFigure, placeFigures, placeTypedFigures };
