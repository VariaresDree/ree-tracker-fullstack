import { startingBanner, TITLES } from '@ree/shared/rewards';

export const RANKED_MIN = 100;

/** What a learner wears, from the server's row (`badge` alone from one before 2026-12-25). */
export const lookIn = (r) => ({ avatar: r.avatar, frame: r.frame, banner: r.banner, title: r.title, badges: (r.badges ?? (r.badge ? [r.badge] : [])).slice(0, 3) }); // a row has room for three
export const bannerFile = ({ banner, uid }) => `/rewards/banners/${banner ?? startingBanner(uid)}.svg`;
/** The title they picked; none for one who never did (everyone starts with the same). */
export const titleOf = (id) => TITLES.find((t) => t.id === id)?.label;
