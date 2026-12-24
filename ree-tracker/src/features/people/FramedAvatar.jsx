// A learner's picture in the frame they wear (public/rewards/frames, drawn by
// scripts/rewards/frames.mjs). `className` sizes the whole; the picture is its middle 66%.
import Avatar from '../../components/Avatar';
import { cn } from '../../components/ui';

export default function FramedAvatar({ name, avatar, frame, className = 'size-32' }) {
  return (
    <span aria-hidden="true" className={cn('relative grid place-items-center shrink-0 aspect-square', className)}>
      <Avatar name={name} avatar={avatar} className={cn('!w-[66%] !h-[66%] !text-3xl', !frame && 'ring-4 ring-[var(--bg-surface)]')} />
      {frame && <img src={`/rewards/frames/${frame}.svg`} alt="" width="240" height="240" draggable="false" className="absolute inset-0 size-full" />}
    </span>
  );
}
