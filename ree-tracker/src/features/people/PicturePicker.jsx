// src/features/people/PicturePicker.jsx
//
// Choose your picture: one of 24 drawn for the app, or your initial on a
// colour. Native radios under the pictures, so arrow keys and a screen reader
// work as in any list of choices.
import { useId, useState } from 'react';
import { AVATAR_PICTURES, AVATAR_TINTS } from '@ree/shared/profile';
import Avatar from '../../components/Avatar';
import { Button, Modal } from '../../components/ui';

const capital = (s) => s[0].toUpperCase() + s.slice(1);
const INITIALS = [{ value: null, label: 'The app’s colours' }, ...AVATAR_TINTS.map((t) => ({ value: `tint:${t}`, label: capital(t) }))];
const PICTURES = AVATAR_PICTURES.map((p) => ({ value: `pic:${p.id}`, label: p.label }));

function Choices({ legend, options, group, name, picked, onPick }) {
  return (
    <fieldset className="flex flex-col gap-3 min-w-0">
      <legend className="text-sm font-semibold text-textMain mb-3">{legend}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-3">
        {options.map((o) => (
          <label key={o.label} title={o.label} className="relative grid place-items-center cursor-pointer rounded-full">
            <input type="radio" name={group} aria-label={o.label} checked={picked === o.value} onChange={() => onPick(o.value)} className="peer absolute inset-0 opacity-0 cursor-pointer" />
            <Avatar
              name={name}
              avatar={o.value}
              className="!w-14 !h-14 !text-xl ring-offset-2 ring-offset-[var(--bg-surface)] transition-shadow peer-checked:ring-[3px] peer-checked:ring-[var(--accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[var(--accent)]"
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function PicturePicker({ name, current, busy, onUse, onClose }) {
  const [picked, setPicked] = useState(current ?? null);
  const group = useId();
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Your picture"
      footer={<Button onClick={() => onUse(picked)} loading={busy} disabled={busy || picked === (current ?? null)}>Use this picture</Button>}
    >
      <div className="flex flex-col gap-6">
        <Choices legend="Pictures" options={PICTURES} group={group} name={name} picked={picked} onPick={setPicked} />
        <Choices legend="Your initial" options={INITIALS} group={group} name={name} picked={picked} onPick={setPicked} />
      </div>
    </Modal>
  );
}
