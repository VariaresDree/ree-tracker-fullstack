// src/features/library-home/search.js
//
// One search over the whole Library. Pure: it's given what each section holds, and
// says what matches every word, by kind, and where each opens.
import { searchText, searchWords } from '@ree/shared/units';
import { findAnything } from '../conversion/everything';
import { topicLessonLink } from '../lessons/lessonContent';

const MOST = 5; // of each kind
const at = (tab, params = {}) => `/library?${new URLSearchParams({ tab, ...Object.fromEntries(Object.entries(params).filter(([, v]) => v != null)) })}`;

/** Best first: a name that starts with what was typed, then one that has it whole, then the rest. */
function ranked(items, query) {
  const typed = searchText(query).trim();
  const rank = (title) => { const t = searchText(title); return t.startsWith(typed) ? 0 : t.includes(typed) ? 1 : 2; };
  return items.map((x, i) => [rank(x.title), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , x]) => x);
}

/**
 * @param {string} query
 * @param {{ folders?: object[], materials?: object[], tos?: object, subtopics?: Array<{ id: string, name: string, subject: string, topic: string }>, cards?: object[], notes?: object[], files?: object[] }} holds
 * @returns {Array<{ id: string, label: string, more: number, hits: Array<{ key: string, title: string, detail: string, to?: string, state?: object, href?: string }> }>}
 */
export function searchLibrary(query, { folders = [], materials = [], tos = {}, subtopics = [], cards = [], notes = [], files = [] }) {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const has = (...texts) => { const all = searchText(texts.filter(Boolean).join(' ')); return words.every((w) => all.includes(w)); };
  const folderName = new Map(folders.map((f) => [f.id, f.name]));

  const handouts = [
    ...folders.filter((f) => has(f.name)).map((f) => ({ key: `d:${f.id}`, title: f.name, detail: 'Folder', to: at('handouts', { folder: f.id }) })),
    ...materials.filter((m) => has(m.name)).map((m) => ({
      key: m.id, title: m.name, detail: folderName.get(m.folderId) || 'Handouts',
      // A website opens in the browser, as it does from its own list.
      ...(m.type === 'link' ? { href: m.url } : { to: at('handouts', { folder: m.folderId, material: m.id }) }),
    })),
  ];
  const lessons = [
    ...Object.entries(tos).flatMap(([subject, topics]) => topics.filter((t) => has(t)).map((topic) => ({ key: `${subject}|${topic}`, title: topic, detail: `${subject}, the whole topic`, to: topicLessonLink(subject, topic) }))),
    ...subtopics.filter((s) => has(s.name)).map((s) => ({ key: s.id, title: s.name, detail: s.topic, to: `${topicLessonLink(s.subject, s.topic)}&at=${encodeURIComponent(s.id)}` })),
  ];
  const formulas = cards.filter((c) => has(c.name, c.symbol, c.topic?.name)).map((c) => ({ key: c.id, title: c.name, detail: c.topic?.name || c.subject || 'Formula card', to: at('formulas'), state: { search: c.name } }));
  const tools = findAnything(query).flatMap((g) => g.hits.map((h) => ({ key: `${g.id}:${h.key}`, title: h.title, detail: h.detail, to: at('conversion', h.to) })));
  const mine = notes.filter((n) => has(n.body, n.target?.name, n.target?.title)).map((n) => ({ key: `${n.targetType}:${n.targetId}`, title: n.body.replace(/\s+/g, ' ').slice(0, 90), detail: n.target?.name || n.target?.topic || 'My notes', to: at('notebook', { view: 'notes' }) }));
  const own = files.filter((x) => has(x.name)).map((x) => ({ key: x.id, title: x.name, detail: 'On this device', to: at('files', { file: x.id }) }));

  return [
    { id: 'handouts', label: 'Handouts', hits: handouts }, { id: 'lessons', label: 'Lessons', hits: lessons }, { id: 'formulas', label: 'Formula cards', hits: formulas },
    { id: 'conversion', label: 'Units and tools', hits: tools }, { id: 'notebook', label: 'My notes', hits: mine }, { id: 'files', label: 'My files', hits: own },
  ].filter((g) => g.hits.length > 0).map((g) => ({ ...g, hits: ranked(g.hits, query).slice(0, MOST), more: Math.max(0, g.hits.length - MOST) }));
}
