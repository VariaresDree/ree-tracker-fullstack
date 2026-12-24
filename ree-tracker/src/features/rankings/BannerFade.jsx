// A learner's banner across the right of a namecard, faded out under the name. It fills its
// (relative) parent; `className` places its right edge and says how far left it reaches.
import { startingBanner } from '@ree/shared/rewards';
import { cn } from '../../components/ui';

export const bannerFile = ({ banner, uid }) => `/rewards/banners/${banner ?? startingBanner(uid)}.svg`;

const FADE = 'linear-gradient(to right, transparent 6%, rgb(0 0 0 / .14) 28%, rgb(0 0 0 / .6) 56%, #000 80%)';

export default function BannerFade({ banner, uid, className }) {
  return (
    <span aria-hidden="true" className={cn('absolute inset-y-0 -z-10 overflow-hidden', className)} style={{ maskImage: FADE, WebkitMaskImage: FADE }}>
      <img src={bannerFile({ banner, uid })} alt="" width="640" height="200" loading="lazy" draggable="false" className="size-full object-cover object-[62%_58%] transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none" />
    </span>
  );
}
