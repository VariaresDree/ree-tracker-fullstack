// src/features/library-home/LibraryResults.jsx
//
// What the Library's search found. It loads with the first letter typed, and so do the
// lists it looks through, from this device's copies first.
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { apiRequest } from '../../services/dbQueries';
import { useStore } from '../../store/useStore';
import NavRow from '../../components/NavRow';
import { Card, EmptyState } from '../../components/ui';
import { ExternalLink, Search } from '../../components/ui/icons';
import { forLearner } from '../materials/handoutVisibility';
import { useMyFiles } from '../my-files/filesStore';
import { useNotes } from '../notebook/notesStore';
import { useReferenceCards } from '../reference/useReferenceCards';
import { useSubtopics } from '../syllabus/useSubtopics';
import { searchLibrary } from './search';
import { TABS } from './sections';

const NO_TOS = {};
const iconOf = (id) => TABS.find((t) => t.id === id).icon;

function useHandouts() {
  const [state, setState] = useState({ folders: [], materials: [], status: 'loading' });
  useEffect(() => {
    let live = true;
    apiRequest('/api/materials')
      .then((r) => { if (live) setState({ ...forLearner({ folders: r?.folders || [], materials: r?.materials || [], quizFiles: [] }), status: 'ready' }); })
      .catch(() => { if (live) setState((s) => ({ ...s, status: 'failed' })); });
    return () => { live = false; };
  }, []);
  return state;
}

export default function LibraryResults({ query }) {
  const uid = useAuth().currentUser?.uid;
  const tos = useStore((s) => s.dynamicTOS) || NO_TOS;
  const { folders, materials, status } = useHandouts();
  const { byTopic, topicIdOf, ready } = useSubtopics();
  const { cards, loading: cardsLoading } = useReferenceCards();
  const { items: notes, status: notesStatus } = useNotes();
  const { files, loaded } = useMyFiles(uid);
  const subtopics = useMemo(() => Object.entries(tos).flatMap(([subject, topics]) => topics.flatMap((topic) => (
    (byTopic.get(topicIdOf(subject, topic)) || []).filter((r) => !r.off).map((r) => ({ id: r.id, name: r.name, subject, topic }))
  ))), [tos, byTopic, topicIdOf]);
  const groups = useMemo(() => searchLibrary(query, { folders, materials, tos, subtopics, cards, notes: notes || [], files }), [query, folders, materials, tos, subtopics, cards, notes, files]);
  const looking = status === 'loading' || cardsLoading || !ready || notesStatus === 'loading' || !loaded;
  const count = groups.reduce((n, g) => n + g.hits.length + g.more, 0);

  return (
    <div className="flex flex-col gap-6">
      <p role="status" className="text-sm text-muted2">
        {count > 0 ? `${count.toLocaleString()} found` : looking ? 'Looking…' : 'Nothing found'}{count > 0 && looking ? ', still looking…' : ''}
        {status === 'failed' && ' The handouts couldn’t be searched just now.'}
      </p>
      {count === 0 && !looking && <EmptyState compact icon={Search} title={`Nothing for “${query.trim()}”`} description="Try one word of it, or a topic’s name." />}
      {groups.map((g) => (
        <section key={g.id} aria-labelledby={`found-${g.id}`} className="flex flex-col gap-1">
          <h2 id={`found-${g.id}`} className="px-3 text-sm font-semibold text-muted2">{g.label}</h2>
          <Card padding="none" className="p-1">
            <ul className="flex flex-col">
              {g.hits.map((h) => (
                <li key={h.key}>
                  <NavRow
                    icon={h.href ? ExternalLink : iconOf(g.id)} label={h.title} detail={h.detail} to={h.href || h.to} state={h.state}
                    {...(h.href ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  />
                </li>
              ))}
            </ul>
          </Card>
          {g.more > 0 && <p className="px-3 text-xs text-muted2">{g.more} more. Add a word to narrow it down.</p>}
        </section>
      ))}
    </div>
  );
}
