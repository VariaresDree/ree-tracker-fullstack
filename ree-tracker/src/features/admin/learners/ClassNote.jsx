// Admin › Learners › Class note: the week's message, written for you, to change and post in the
// group chat. Notifications reach almost no one, so the chat is how the class is reached.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Button, FormField, Modal, Skeleton, Textarea } from '../../../components/ui';
import { Copy, Share2 } from '../../../components/ui/icons';
import { canShare, shareText } from '../../../utils/shareText';
import { todayManila } from '../../../utils/manilaDate';
import { listNights } from '../../battle-nights/nightsApi';
import { phaseAt } from '../../battle-nights/nightTime';
import { classNote } from './noteText';

export default function ClassNote({ week, onClose }) {
  const [text, setText] = useState(null); // null until the next battle night is known

  useEffect(() => {
    let live = true;
    const write = (night) => { if (live) setText(classNote({ week, night, today: todayManila() })); };
    // Without the nights it still says the rest.
    listNights().then(({ items, serverNow }) => write(items.find((n) => phaseAt(n, serverNow) !== 'over')), () => write(null));
    return () => { live = false; };
    // Written once, when it opens: a new count mustn't undo what was changed by hand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const post = async () => {
    const done = await shareText({ title: 'REE.ai class note', text });
    if (done === 'closed') return;
    if (done === 'failed') { toast.error('Couldn’t copy. Select the message and copy it instead.'); return; }
    if (done === 'copied') toast.success('Copied. Paste it in your group chat.');
    onClose();
  };

  return (
    <Modal
      open onClose={onClose} title="Class note" keyboardSafe
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={post} disabled={!text?.trim()}>
            {canShare() ? <><Share2 size={16} strokeWidth={1.75} aria-hidden="true" /> Share</> : <><Copy size={16} strokeWidth={1.75} aria-hidden="true" /> Copy</>}
          </Button>
        </>
      )}
    >
      {text === null
        ? <div role="status"><span className="sr-only">Writing the note…</span><Skeleton className="h-72" /></div>
        : (
          <FormField label="Message" hint="From the class’s last 7 days: numbers, never names. Change anything before you post it.">
            <Textarea rows={18} value={text} onChange={(e) => setText(e.target.value)} />
          </FormField>
        )}
    </Modal>
  );
}
