// src/features/people/PicturePicker.jsx
//
// Choose your picture: one of 24 drawn for the app, your initial on a colour, or
// your own photo, placed in a circle first (PhotoPlacer). Native radios under the pictures, so arrow keys and a screen reader
// work as in any list of choices.
import { useEffect, useId, useRef, useState } from 'react';
import { AVATAR_PICTURES, AVATAR_TINTS } from '@ree/shared/profile';
import Avatar from '../../components/Avatar';
import { Button, Modal } from '../../components/ui';
import { Camera } from '../../components/ui/icons';
import PhotoPlacer from './PhotoPlacer';
import { jpegOf, openPhoto } from './photoFile';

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

const MIDDLE = { zoom: 1, x: 0, y: 0 };

export default function PicturePicker({ name, current, busy, onUse, onUsePhoto, onClose }) {
  const [picked, setPicked] = useState(current ?? null);
  const [photo, setPhoto] = useState(null);
  const [place, setPlace] = useState(MIDDLE);
  const [problem, setProblem] = useState(false);
  const [opening, setOpening] = useState(false);
  const fileRef = useRef(null);
  const latest = useRef(0); // the last file chosen; 0 once this is closed
  const group = useId();
  useEffect(() => () => photo?.close(), [photo]);
  useEffect(() => () => { latest.current = 0; }, []);

  const choose = async (file) => {
    if (!file) return;
    const turn = performance.now();
    latest.current = turn;
    setProblem(false);
    setOpening(true);
    const next = await openPhoto(file).catch(() => null);
    if (latest.current !== turn) { next?.close(); return; } // another was chosen, or this closed
    setOpening(false);
    if (!next) { setProblem(true); return; }
    setPlace(MIDDLE);
    setPhoto(next);
  };

  if (photo) {
    return (
      // Its own key: a new sheet, so the keyboard moves into it and it's read out.
      <Modal
        key="place"
        open
        onClose={onClose}
        size="lg"
        title="Place your photo"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setPhoto(null)} disabled={busy}>Back</Button>
            <Button onClick={() => onUsePhoto(jpegOf(photo, place))} loading={busy} disabled={busy}>Use this photo</Button>
          </>
        )}
      >
        <PhotoPlacer photo={photo} place={place} onPlace={setPlace} />
      </Modal>
    );
  }

  return (
    <Modal
      key="pick"
      open
      onClose={onClose}
      size="lg"
      title="Your picture"
      footer={<Button onClick={() => onUse(picked)} loading={busy} disabled={busy}>Use this picture</Button>}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2 items-start">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            aria-label="Choose a photo"
            hidden
            onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }}
          />
          <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={opening}><Camera size={16} strokeWidth={1.75} aria-hidden="true" /> Use your own photo</Button>
          {problem && <p role="alert" className="text-sm text-danger">This device can’t open that file as a picture. Try a JPEG or PNG.</p>}
        </div>
        <Choices legend="Pictures" options={PICTURES} group={group} name={name} picked={picked} onPick={setPicked} />
        <Choices legend="Your initial" options={INITIALS} group={group} name={name} picked={picked} onPick={setPicked} />
      </div>
    </Modal>
  );
}
