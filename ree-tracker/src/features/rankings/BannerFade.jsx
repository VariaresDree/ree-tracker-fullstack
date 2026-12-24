// A learner's banner at the right of a namecard, faded in from the left. It stands after the
// words in the row and takes the room they leave (at most 60%), so nothing is ever written on it.
import { cn } from '../../components/ui';
import { bannerFile } from './constants';

const FADE = 'linear-gradient(to right, transparent, rgb(0 0 0 / .25) 16%, rgb(0 0 0 / .8) 44%, #000 62%)';

export default function BannerFade({ banner, uid, className }) {
  return (
    <span aria-hidden="true" className={cn('relative overflow-hidden self-stretch flex-1 max-w-[60%] ml-auto', className)} style={{ maskImage: FADE, WebkitMaskImage: FADE }}>
      <img src={bannerFile({ banner, uid })} alt="" width="640" height="200" loading="lazy" draggable="false" className="absolute inset-0 size-full object-cover object-[62%_58%] transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none" />
    </span>
  );
}
