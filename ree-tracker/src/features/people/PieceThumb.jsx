// A piece as it will look: a frame on your own picture, a banner, a picture, a title on its plate.
import Avatar from '../../components/Avatar';
import { cn } from '../../components/ui';
import FramedAvatar from './FramedAvatar';
import TitlePlate from './TitlePlate';

export function BannerThumb({ id, className = 'w-full' }) {
  return <img src={`/rewards/banners/${id}.svg`} alt="" width="640" height="200" loading="lazy" draggable="false" className={cn('aspect-[16/5] object-cover rounded-[var(--radius-sm)]', className)} />;
}

/** `kind`: 'frame', 'banner', 'picture' or 'title'. */
export default function PieceThumb({ kind, piece, name, avatar }) {
  if (kind === 'frame') return <FramedAvatar name={name} avatar={avatar} frame={piece.id} className="size-18" />;
  if (kind === 'banner') return <BannerThumb id={piece.id} className="w-32" />;
  if (kind === 'picture') return <Avatar name={name} avatar={`art:${piece.id}`} className="!w-16 !h-16" />;
  return <TitlePlate title={piece} />;
}
