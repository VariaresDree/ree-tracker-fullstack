// A learner's picture in the frame they wear (public/rewards/frames, drawn by
// scripts/rewards/frames.mjs). `className` sizes the whole; the picture is its middle 66%, so
// pictures line up in a list whether or not they are framed. `initial` sizes the letter that
// stands in for a picture; `ringed` sets an unframed one off from a banner behind it.
import Avatar from '../../components/Avatar';
import { cn } from '../../components/ui';

export default function FramedAvatar({ name, avatar, frame, className = 'size-32', initial = '!text-3xl', ringed = false }) {
  return (
    <span aria-hidden="true" className={cn('relative grid place-items-center shrink-0 aspect-square', className)}>
      <Avatar name={name} avatar={avatar} className={cn('!w-[66%] !h-[66%]', initial, ringed && !frame && 'ring-4 ring-[var(--bg-surface)]')} />
      {frame && <img src={`/rewards/frames/${frame}.svg`} alt="" width="240" height="240" loading="lazy" draggable="false" className="absolute inset-0 size-full max-w-none" />}
    </span>
  );
}
