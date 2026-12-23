// A learner's photo as the app sends it: a small square JPEG drawn on the
// device, so the original never travels. Checked from the bytes, never from what
// the sender says, and kept without any details block (where it was taken, the
// camera): the app sends none, but Safari adds its own and a sender could.
'use strict';

const { randomBytes } = require('crypto');
const { imageInfo } = require('./figures');

const PHOTO_EDGE = 192;
const MAX_PHOTO_BYTES = 40 * 1024;

// The JPEG without its APP1-APP15 and comment blocks, or null when it doesn't
// read as one. From the scan (SOS) on it is all picture.
function withoutDetails(b) {
    const parts = [b.subarray(0, 2)];
    let at = 2;
    while (at + 4 <= b.length) {
        if (b[at] !== 0xff) return null;
        const marker = b[at + 1];
        if (marker === 0xda) return Buffer.concat([...parts, b.subarray(at)]);
        const end = at + 2 + b.readUInt16BE(at + 2);
        const details = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
        if (!details) parts.push(b.subarray(at, end));
        at = end;
    }
    return null;
}

/** { id, bytes }, or null when it isn't one. */
function readPhoto(data) {
    const bytes = Buffer.from(data, 'base64');
    if (bytes.length > MAX_PHOTO_BYTES) return null;
    const info = imageInfo(bytes);
    if (info?.mime !== 'image/jpeg' || info.width !== PHOTO_EDGE || info.height !== PHOTO_EDGE) return null;
    const clean = withoutDetails(bytes);
    return clean && { id: randomBytes(16).toString('hex'), bytes: clean };
}

module.exports = { MAX_PHOTO_BYTES, readPhoto };
