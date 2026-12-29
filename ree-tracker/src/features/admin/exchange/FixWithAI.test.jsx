import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { questionContentHash } from '@ree/shared/questionReplace';

const db = { fetchQuestionsForChecking: vi.fn(), previewReplacements: vi.fn(), replaceQuestions: vi.fn() };
vi.mock('../../../services/dbQueries', () => db);
const copyText = vi.fn(async () => true);
vi.mock('../../exam-export/deliver', () => ({ copyText: (...a) => copyText(...a), canDownloadFiles: () => false, downloadBlob: vi.fn() }));
vi.mock('../../../components/LatexRenderer', () => ({ default: ({ content }) => <span>{content}</span> }));
vi.mock('../../../store/useStore', () => ({ useStore: (select) => select({ dynamicTOS: { EE: ['Circuits'] } }) }));
const toast = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), loading: vi.fn(() => 't'), dismiss: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));

const { default: FixWithAI } = await import('./FixWithAI');
const { toExchangeBlock, parseExchange } = await import('./aiExchange');

const live = (id, over = {}) => {
  const q = { id, subject: 'EE', subtopic: 'Circuits', type: 'calculation', difficulty: 2, text: `Live stem ${id}, long enough?`, options: ['1 A', '2 A', '3 A', '4 A'], answer: '2 A', fixedExplanation: 'Old solution text for this one.', recorded: 4, unrecorded: 2, inBattle: false, ...over };
  return { ...q, hash: questionContentHash(q) };
};
// A whole explanation in the layout, with its Answer line (null: left out).
const laidOut = (answer = '**Answer:** $2\\ \\text{A}$ is the current.') => ['**Key idea:** One path, one current.', '**Why:** The same current passes through every part of a series circuit.', answer, '**Why the others are wrong:**\n- They split the current.', '**Remember:** Series: same current.'].filter(Boolean).join('\n\n');
const reply = (q, { stem = q.text, key = 'B', explanation = laidOut(), verdict = 'formatted', notes = '', options = q.options, hash = q.hash } = {}) => [
  '===QUESTION===', `id: ${q.id}`, `hash: ${hash}`, 'subject: EE', 'topic: Circuits', `verdict: ${verdict}`,
  '---STEM---', stem, '---OPTIONS---', ...options.map((o, i) => `${'ABCD'[i]}. ${o}`), '---KEY---', key, '---EXPLANATION---', explanation, '---NOTES---', notes, '===END===',
].join('\n');

const show = (props) => render(<FixWithAI {...props} />);
async function compare(text, items) {
  db.previewReplacements.mockResolvedValue({ items });
  fireEvent.change(screen.getByLabelText(/corrected questions/), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: /Compare with the live/ }));
  await screen.findByRole('region', { name: /Step 4/ });
}

beforeEach(() => vi.clearAllMocks());

describe('export', () => {
  it('loads a page, shows progress and a prompt with ids and hashes', async () => {
    const q = live('q1');
    db.fetchQuestionsForChecking.mockResolvedValue({ items: [q], total: 16333, checked: 240 });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Load questions' }));
    expect(await screen.findByText('Checked 240 of 16,333')).toBeInTheDocument();
    expect(db.fetchQuestionsForChecking).toHaveBeenCalledWith(expect.objectContaining({ subject: 'EE', unchecked: true, limit: 10 }));
    const prompt = screen.getByLabelText('Prompt and questions').value;
    expect(prompt).toContain('id: q1');
    expect(prompt).toContain(`hash: ${q.hash}`);
    expect(prompt).toMatch(/same number of options, in the same order/);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(copyText).toHaveBeenCalledWith(prompt));
  });

  it('an exported block reads back as the same question', () => {
    const q = live('q1');
    const [read] = parseExchange(toExchangeBlock(q)).questions;
    expect(read).toMatchObject({ id: 'q1', hash: q.hash, text: q.text, options: q.options, answer: '2 A', fixedExplanation: q.fixedExplanation });
  });
});

describe('comparing', () => {
  it('ticks a clean formatting fix, and shows before and after', async () => {
    const q = live('q1');
    show();
    await compare(reply(q), [q]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeChecked();
    expect(screen.getByText('Now')).toBeInTheDocument();
    expect(screen.getByText('After')).toBeInTheDocument();
    expect(screen.getByText('Explanation', { selector: 'span,div' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply 1' })).toBeEnabled();
  });

  it('never ticks a key change for you, and says what it would do', async () => {
    const q = live('q1');
    show();
    await compare(reply(q, { key: 'C', verdict: 'corrected', notes: 'The key forgot root three.', explanation: '**Answer:** 3 A is the current.' }), [q]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).not.toBeChecked();
    expect(screen.getAllByText('Key changes').length).toBeGreaterThan(1);
    expect(screen.getByText(/regrades 4 past answers; 2 more stored no option/)).toBeInTheDocument();
    expect(screen.getByText(/The key forgot root three/)).toBeInTheDocument();
  });

  it('a changed value in the key’s own slot is no key change, but is never ticked for you', async () => {
    const q = live('q1');
    show();
    await compare(reply(q, { options: ['1 A', '2.5 A', '3 A', '4 A'], verdict: 'formatted', explanation: '**Answer:** 2.5 A is the current.' }), [q]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).not.toBeChecked();
    expect(screen.getByText(/A number changed in the stem or an option/)).toBeInTheDocument();
  });

  it('a change of numbers’ formatting alone can be ticked', async () => {
    const q = live('q1');
    const options = ['$1\\ \\text{A}$', '$2\\ \\text{A}$', '$3\\ \\text{A}$', '$4\\ \\text{A}$'];
    show();
    await compare(reply(q, { options }), [q]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeChecked();
  });

  it('leaves a corrected verdict unticked, whatever it changed', async () => {
    const q = live('q1');
    show();
    await compare(reply(q, { verdict: 'corrected', notes: 'Reworded the stem.' }), [q]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).not.toBeChecked();
  });

  it('leaves an unsure verdict unticked', async () => {
    const q = live('q1');
    show();
    await compare(reply(q, { verdict: 'unsure', notes: 'Values look off.' }), [q]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).not.toBeChecked();
    expect(screen.getByText(/The AI is unsure/)).toBeInTheDocument();
  });

  it.each([
    ['edited since export', { hash: 'old' }, /edited after you exported/],
    ['reordered options', { options: ['2 A', '1 A', '3 A', '4 A'] }, /reordered the options/],
    ['fewer options', { options: ['1 A', '2 A', '3 A'] }, /changed the number of options/],
  ])('refuses %s: no tick possible', async (_name, over, words) => {
    const q = live('q1');
    show();
    await compare(reply(q, { key: 'A', ...over }), [q]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(words);
  });

  it('refuses a question in a running battle', async () => {
    const q = live('q1', { inBattle: true });
    show();
    await compare(reply(q), [q]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeDisabled();
    expect(screen.getByText(/running battle/)).toBeInTheDocument();
  });

  // DeepSeek's reply of 2026-12-29: the prompt's own layout for a conceptual item had no Answer line.
  it('fills in the Answer line from the key when the reply leaves it out, and still ticks it', async () => {
    const q = live('q1', { type: 'conceptual' });
    db.replaceQuestions.mockResolvedValue({ applied: [{ id: 'q1', hash: 'h' }], skipped: [] });
    show();
    await compare(reply(q, { explanation: laidOut(null) }), [q]);
    expect(screen.getByText(/had no Answer line, so it was filled in from the key/)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1' }));
    await waitFor(() => expect(db.replaceQuestions).toHaveBeenCalled());
    expect(db.replaceQuestions.mock.calls[0][0][0].fixedExplanation).toBe(laidOut('**Answer:** 2 A'));
  });

  it('says which other parts of the layout are missing, and leaves it unticked', async () => {
    const q = live('q1', { type: 'conceptual' });
    show();
    await compare(reply(q, { explanation: '**Key idea:** One path, one current.\n\n**Why:** The same current passes through.\n\n**Answer:** 2 A' }), [q]);
    expect(screen.getByText('The explanation is missing: Why the others are wrong, Remember')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).not.toBeChecked();
  });

  it('puts an old version back exactly as it was, whatever its layout', async () => {
    const old = live('q1');
    const now = live('q1', { fixedExplanation: laidOut('**Answer:** 2 A') });
    db.replaceQuestions.mockResolvedValue({ applied: [{ id: 'q1', hash: 'h' }], skipped: [] });
    show();
    await compare(toExchangeBlock({ ...old, hash: now.hash }), [now]);
    expect(screen.queryByText(/Answer line|is missing/)).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1' }));
    await waitFor(() => expect(db.replaceQuestions).toHaveBeenCalled());
    expect(db.replaceQuestions.mock.calls[0][0][0].fixedExplanation).toBe(old.fixedExplanation);
  });

  it('leaves an explanation the AI kept as it was alone', async () => {
    const q = live('q1');
    show();
    await compare(reply(q, { explanation: q.fixedExplanation, verdict: 'ok' }), [q]);
    expect(screen.getByText('No change')).toBeInTheDocument();
    expect(screen.queryByText(/Answer line|is missing/)).toBeNull();
  });

  // Two of the owner's 25 on 2026-12-29 were left unticked for an option they had all along, one for R₁ written as $R_1$.
  it('ticks a question that had "none of the above" already, not one that gains it', async () => {
    const had = live('q1', { options: ['1 A', '2 A', '3 A', 'None of the above'] });
    const gains = live('q2');
    show();
    await compare(`${reply(had)}\n${reply(gains, { options: ['1 A', '2 A', '3 A', 'None of the above'] })}`, [had, gains]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Apply question 2' })).not.toBeChecked();
    expect(screen.getAllByText('Uses "all/none of the above"')).toHaveLength(1);
  });

  it('a subscript put into math is formatting, not a changed number', async () => {
    const q = live('q1', { text: 'What is the current in R₂ if R₂ = 2R₁?' });
    show();
    await compare(reply(q, { stem: 'What is the current in $R_2$ if $R_2 = 2R_1$?' }), [q]);
    expect(screen.queryByText(/A number changed/)).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeChecked();
  });

  it('flags an explanation that contradicts the key', async () => {
    const q = live('q1');
    show();
    await compare(reply(q, { explanation: '**Answer:** 9 A is what this works out to.' }), [q]);
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).not.toBeChecked();
    expect(screen.getByText(/doesn't match the key/)).toBeInTheDocument();
  });

  it('says when a reply has no ids', async () => {
    show();
    fireEvent.change(screen.getByLabelText(/corrected questions/), { target: { value: '===QUESTION===\nsubject: EE\n---STEM---\nA stem?\n---OPTIONS---\nA. a\nB. b\n---KEY---\nA\n===END===' } });
    fireEvent.click(screen.getByRole('button', { name: /Compare with the live/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/1 question had no id/);
    expect(db.previewReplacements).not.toHaveBeenCalled();
  });

  it('filters to key changes', async () => {
    const a = live('q1');
    const b = live('q2');
    show();
    await compare(`${reply(a)}\n${reply(b, { key: 'C', explanation: '**Answer:** 3 A is the current.' })}`, [a, b]);
    fireEvent.click(screen.getByRole('radio', { name: 'Key changes' }));
    const list = within(screen.getByRole('region', { name: /Step 4/ }));
    expect(list.getAllByRole('checkbox')).toHaveLength(1);
    expect(list.getByRole('checkbox', { name: 'Apply question 2' })).toBeInTheDocument();
  });
});

describe('applying', () => {
  it('sends a key change only when ticked on purpose, then offers the old versions back', async () => {
    const q = live('q1');
    db.replaceQuestions.mockResolvedValue({ applied: [{ id: 'q1', hash: 'newhash', keyChanged: true }], skipped: [] });
    const onSaved = vi.fn();
    show({ onSaved });
    await compare(reply(q, { key: 'C', explanation: '**Answer:** 3 A is the current.' }), [q]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Apply question 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1' }));
    await waitFor(() => expect(db.replaceQuestions).toHaveBeenCalled());
    expect(db.replaceQuestions.mock.calls[0][0][0]).toMatchObject({ id: 'q1', hash: q.hash, answer: '3 A', confirmKeyChange: true });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole('button', { name: /Copy the old versions/ }));
    await waitFor(() => expect(copyText).toHaveBeenCalled());
    const undo = copyText.mock.calls.at(-1)[0];
    expect(undo).toContain('hash: newhash');
    expect(parseExchange(undo).questions[0].answer).toBe('2 A');
  });

  it('adds a picture from a file: ticked, though its description has numbers, and Undo is sent as Undo', async () => {
    const q = live('q1');
    db.replaceQuestions.mockResolvedValue({ applied: [{ id: 'q1', hash: 'newhash' }], skipped: [] });
    const { container } = show();
    const stem = `${q.text}\n\n![A 12 V source and 3 ohms](data:image/png;base64,iVBORw0KGgo=)`;
    const file = new File([reply(q, { stem, explanation: q.fixedExplanation })], 'pictures.txt', { type: 'text/plain' });
    file.text = async () => reply(q, { stem, explanation: q.fixedExplanation });
    db.previewReplacements.mockResolvedValue({ items: [q] });
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByLabelText(/corrected questions/).value).toContain('data:image/png'));
    fireEvent.click(screen.getByRole('button', { name: /Compare with the live/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Apply 1' }));
    await waitFor(() => expect(db.replaceQuestions).toHaveBeenCalledTimes(1));
    expect(db.replaceQuestions.mock.calls[0][0][0]).toMatchObject({ text: stem });
    expect(db.replaceQuestions.mock.calls[0][0][0]).not.toHaveProperty('undo');
    fireEvent.click(await screen.findByRole('button', { name: /Copy the old versions/ }));
    await waitFor(() => expect(copyText).toHaveBeenCalled());
    await compare(copyText.mock.calls.at(-1)[0], [{ ...q, text: `${q.text}\n\n![A](/figures/x.png)`, hash: 'newhash' }]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Apply question 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1' }));
    await waitFor(() => expect(db.replaceQuestions).toHaveBeenCalledTimes(2));
    expect(db.replaceQuestions.mock.calls[1][0][0]).toMatchObject({ text: q.text, undo: true });
  });

  it('keeps a row the server skipped, with the reason', async () => {
    const q = live('q1');
    db.replaceQuestions.mockResolvedValue({ applied: [], skipped: [{ id: 'q1', reason: 'in-battle' }] });
    show();
    await compare(reply(q), [q]);
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1' }));
    expect(await screen.findByText(/running battle/)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeDisabled();
  });

  it('keeps everything when a request fails', async () => {
    const q = live('q1');
    db.replaceQuestions.mockRejectedValue(new Error('Network'));
    show();
    await compare(reply(q), [q]);
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('checkbox', { name: 'Apply question 1' })).toBeChecked();
  });
});
