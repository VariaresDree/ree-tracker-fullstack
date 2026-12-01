// What a 413 says when a body is over express.json's limit (server.js): a
// module pack is split in two; anything else was usually an admin's photos.
'use strict';

const PACK_PATH = /\/import-pack\/?$/;

function tooLargeMessage(path) {
    return PACK_PATH.test(String(path || ''))
        ? 'That pack is too large to send at once (over 2 MB). Split it into two packs.'
        : 'That upload is too large. Send fewer or smaller images.';
}

module.exports = { tooLargeMessage };
