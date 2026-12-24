export const RANKED_MIN = 100;

/** What a learner wears, from the server's row (`badge` alone from one before 2026-12-25). */
export const lookIn = (r) => ({ avatar: r.avatar, frame: r.frame, banner: r.banner, title: r.title, badges: r.badges ?? (r.badge ? [r.badge] : []) });
