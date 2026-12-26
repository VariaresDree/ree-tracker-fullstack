// What reaching a level gives you to wear, drawn on your own picture.
import PieceThumb from '../people/PieceThumb';
import { useStore } from '../../store/useStore';
import { useAuth } from '../../contexts/AuthContext';

export default function Brings({ pieces }) {
  const { currentUser } = useAuth();
  const avatar = useStore((s) => s.stats?.avatar);
  if (pieces.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-end gap-x-3 gap-y-2">
      {pieces.map(({ kind, piece, says }) => (
        <li key={`${kind}-${piece.id}`} className="flex flex-col items-center gap-1">
          <span aria-hidden="true"><PieceThumb kind={kind} piece={piece} name={currentUser?.displayName || currentUser?.email} avatar={avatar} /></span>
          <span className="text-xs text-muted2 text-center text-balance">{says}</span>
        </li>
      ))}
    </ul>
  );
}
