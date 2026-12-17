// Pictures in questions and explanations. A picture is one Markdown image in
// the text, pointing at /figures/<id>-<width>x<height>.<ext>, so every screen,
// offline copy and battle that carries the text carries the picture too. The
// size is in the address so its space is kept before it loads. The bytes are
// in the Figure table (services/figures.js).
'use strict';

const FIGURE_PATH = /^\/figures\/([0-9a-f]{32})-(\d{1,4})x(\d{1,4})\.(webp|png|jpg)$/;
const MD_IMAGE = /!\[([^\]]*)\]\(\s*([^)\s]*)[^)]*\)/g;

/** { id, width, height } of a picture's address; null when it isn't one of ours. */
function parseFigurePath(path) {
    const m = FIGURE_PATH.exec(String(path || ''));
    return m ? { id: m[1], width: Number(m[2]), height: Number(m[3]) } : null;
}

/** A description that can't break the Markdown or the math around it. */
const cleanAlt = (alt) => String(alt || '').replace(/[[\]()$\\`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);

const figureMarkdown = (alt, path) => `![${cleanAlt(alt)}](${path})`;

module.exports = { FIGURE_PATH, MD_IMAGE, parseFigurePath, cleanAlt, figureMarkdown };
