// The module packs in what the admin picked: .json files, and the .json files
// inside any .zip. Every file gets an entry, so one that can't be read says so
// beside the ones that can.
const MAX_PACK_BYTES = 4 * 1024 * 1024; // the server takes 2 MB a pack
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
const baseName = (path) => path.split('/').pop();

/** The pack in a file or pasted text; a readable reason when it isn't one. */
export function parsePack(text) {
  let pack;
  try {
    pack = JSON.parse(text);
  } catch {
    throw new Error('That isn’t a pack: the text isn’t valid JSON. Copy the whole file, from { to }.');
  }
  if (pack?.format !== 'ree-module-pack/1') throw new Error('That isn’t a module pack (its "format" should be "ree-module-pack/1").');
  return pack;
}

function entryOf(name, text) {
  try {
    return { name, pack: parsePack(text) };
  } catch (err) {
    return { name, error: err.message };
  }
}

async function packsInZip(file) {
  const { unzip, strFromU8 } = await import('fflate');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const big = [];
  const files = await new Promise((resolve, reject) => {
    unzip(bytes, {
      filter: (f) => {
        if (!/\.json$/i.test(f.name) || /(^|\/)(__MACOSX\/|\.)/.test(f.name)) return false;
        if (f.originalSize > MAX_PACK_BYTES) { big.push(f.name); return false; }
        return true;
      },
    }, (err, out) => (err ? reject(err) : resolve(out)));
  });
  return [
    ...Object.entries(files).map(([path, data]) => entryOf(baseName(path), strFromU8(data))),
    ...big.map((path) => ({ name: baseName(path), error: 'That file is too big to be a pack.' })),
  ];
}

/** [{ name, pack }] or [{ name, error }], in name order ("exam-2" before "exam-10"). */
export async function readPackFiles(files) {
  const found = await Promise.all(files.map(async (file) => {
    const zip = /\.zip$/i.test(file.name);
    try {
      if (zip) {
        const inside = await packsInZip(file);
        return inside.length ? inside : [{ name: file.name, error: 'No .json pack in this .zip.' }];
      }
      return [entryOf(file.name, await file.text())];
    } catch {
      return [{ name: file.name, error: zip ? 'This .zip couldn’t be opened.' : 'This couldn’t be read. If it’s a folder, open it and pick the files inside, or zip it.' }];
    }
  }));
  return found.flat().sort(byName);
}
