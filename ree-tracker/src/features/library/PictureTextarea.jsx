// A text box that takes pictures: "Add picture" (a file, or the camera on a
// phone), or a screenshot pasted into the box. The picture is described, then
// saved, and its line goes at the end of the text, where it can be moved.
import { useRef, useState } from 'react';
import { cleanAlt, figureMarkdown } from '@ree/shared/figures';
import { Button, FormField, Input, Textarea } from '../../components/ui';
import { ImagePlus } from '../../components/ui/icons';
import { apiRequest } from '../../services/dbQueries';
import { prepareFigure } from '../../utils/prepareFigure';

export default function PictureTextarea({ value, onText, ...rest }) {
  const fileRef = useRef(null);
  const [picture, setPicture] = useState(null);
  const [alt, setAlt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const take = async (file) => {
    setError('');
    setBusy(true);
    try {
      setPicture(await prepareFigure(file));
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };
  const close = () => { setPicture(null); setAlt(''); setError(''); };
  const add = async () => {
    setError('');
    setBusy(true);
    try {
      const { path } = await apiRequest('/api/figures', 'POST', { data: picture }, { timeoutMs: 60_000 });
      onText(`${String(value || '').trimEnd()}\n\n${figureMarkdown(alt, path)}`.trimStart());
      close();
    } catch (err) {
      setError(err.message || 'Couldn’t save the picture.');
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        {...rest}
        value={value}
        onChange={(e) => onText(e.target.value)}
        onPaste={(e) => {
          const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
          if (file) { e.preventDefault(); take(file); }
        }}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => { const [file] = e.target.files; e.target.value = ''; if (file) take(file); }}
      />
      {!picture && (
        <Button type="button" size="sm" variant="secondary" className="self-start" loading={busy} disabled={busy} onClick={() => fileRef.current?.click()}>
          <ImagePlus size={14} strokeWidth={1.75} aria-hidden="true" /> Add picture
        </Button>
      )}
      {picture && (
        <div className="flex flex-col gap-3 rounded-[var(--radius-default)] border border-border p-3">
          <img src={picture} alt="The picture you picked" className="max-h-60 max-w-full self-start rounded-[var(--radius-sm)] bg-white" />
          <FormField label="What the picture shows" hint="Read aloud to learners who can’t see it, and shown if it doesn’t load. Don’t give the answer away.">
            {/* Enter adds the picture instead of submitting the form around it. */}
            <Input value={alt} maxLength={300} onChange={(e) => setAlt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (cleanAlt(alt) && !busy) add(); } }} placeholder="Series RL circuit: 12 V source, 4 Ω, 2 H" />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={add} loading={busy} disabled={busy || !cleanAlt(alt)}>Add to the text</Button>
            <Button type="button" size="sm" variant="ghost" onClick={close} disabled={busy}>Cancel</Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-[var(--accent-danger)]">{error}</p>}
    </div>
  );
}
