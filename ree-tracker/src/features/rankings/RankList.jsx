// What all three lists share: the top three on the podium, everyone else as
// rows, your own row pinned while it is below the screen, and the sheet a tap
// on anyone opens. `rows` are { uid, rank, name, ...lookIn(row), main, unit, detail, change,
// presence, facts, subjects }.
import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import LearnerSheet from './LearnerSheet';
import Podium from './Podium';
import { RankRow } from './RankRow';
import useOwnRowPin from './useOwnRowPin';

export default function RankList({ rows, label }) {
  const uid = useAuth().currentUser?.uid;
  const [ownRef, pinned] = useOwnRowPin();
  const [openUid, setOpenUid] = useState(null);
  const top = rows.filter((r) => r.rank <= 3);
  const rest = rows.filter((r) => r.rank > 3);
  const mine = rest.find((r) => r.uid === uid);
  return (
    <section aria-label={label} className="@container flex flex-col">
      <Podium rows={top} uid={uid} onOpen={setOpenUid} />
      {rest.length > 0 && (
        <ol start={4} aria-label="4th place and below" className="flex flex-col gap-2 pt-3 border-t border-border">
          {rest.map((r) => <RankRow key={r.uid} {...r} me={r.uid === uid} onOpen={setOpenUid} rowRef={r.uid === uid ? ownRef : undefined} />)}
          {mine && pinned && <RankRow key="pinned" {...mine} me pinned />}
        </ol>
      )}
      <LearnerSheet row={rows.find((r) => r.uid === openUid) || null} label={label} onClose={() => setOpenUid(null)} />
    </section>
  );
}
