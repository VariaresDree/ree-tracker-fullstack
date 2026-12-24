// src/components/Avatar.jsx
//
// A learner's picture in a circle: one drawn for the app, their own photo, or
// their initial on a colour. `avatar` is 'pic:<id>' (public/avatars/<id>.svg),
// 'art:<id>' (public/rewards/pictures), 'tint:<id>' (@ree/shared/profile) or 'photo:<id>'; without one, the initial on the theme's own colours.
// Decoration: the name is always beside it.
import { useState } from 'react';
import { apiAsset } from '../utils/apiAsset';
import { TINTS } from './avatarTints';

const parse = (avatar) => /^(?:(pic|art|tint):([a-z-]+)|(photo):([0-9a-f]{32}))$/.exec(avatar || '')?.slice(1).filter(Boolean) || [];
const FILE = { pic: (id) => `/avatars/${id}.svg`, art: (id) => `/rewards/pictures/${id}.svg`, photo: (id) => apiAsset(`/photos/${id}.jpg`) };

export default function Avatar({ name, avatar, className = '' }) {
  const [kind, id] = parse(avatar);
  const [failed, setFailed] = useState(null); // the picture whose file didn't load
  const tint = kind === 'tint' && TINTS[id];
  const shape = `w-9 h-9 shrink-0 rounded-full ${className}`;
  if (FILE[kind] && failed !== id) {
    return <img src={FILE[kind](id)} alt="" aria-hidden="true" draggable="false" onError={() => setFailed(id)} className={`${shape} object-cover`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`${shape} ${tint ? '' : 'bg-gradient-to-tr from-[var(--accent)] to-[var(--accent-signal)]'} flex items-center justify-center ${tint ? 'text-white' : 'text-[var(--on-accent)]'} font-bold text-sm`}
      style={tint ? { background: `linear-gradient(45deg, ${tint[0]}, ${tint[1]})` } : undefined}
    >
      {(name || 'R').trim().charAt(0).toUpperCase() || 'R'}
    </span>
  );
}
