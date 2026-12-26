// The ten stops of the road (services/badges.js `road`; the server says how many badge
// levels each needs), and where each stands on the painting, 1280 by 340
// (scripts/rewards/road.mjs draws the path through the same points).
export const ROAD_SIZE = [1280, 340];
export const STOPS = [
  { name: 'The town gate', at: [82, 268] },
  { name: 'The rice fields', at: [208, 236] },
  { name: 'The footbridge', at: [330, 276] },
  { name: 'The market', at: [456, 236] },
  { name: 'The harbour', at: [588, 272] },
  { name: 'The tower line', at: [712, 224] },
  { name: 'The observatory', at: [836, 248] },
  { name: 'The cloud pass', at: [950, 186] },
  { name: 'The last ridge', at: [1062, 152] },
  { name: 'The summit', at: [1188, 96] },
];
