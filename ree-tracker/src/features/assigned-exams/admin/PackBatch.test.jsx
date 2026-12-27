// Several packs at once: picked as files or as one .zip, checked one by one,
// imported as drafts, then published together.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { zipSync, strToU8 } from 'fflate';
import { apiRequest } from '../../../services/dbQueries';
import PackImport from './PackImport';
import { readPackFiles } from './packFiles';

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../../../services/dbQueries', () => ({ apiRequest: vi.fn() }));

const pack = (title, over = {}) => ({ format: 'ree-module-pack/1', subject: 'EE', topic: 'Electric Circuits 1', publish: true, questions: [], sets: [{ title }], ...over });
const fileOf = (name, body) => {
  const bytes = body instanceof Uint8Array ? body : new TextEncoder().encode(typeof body === 'string' ? body : JSON.stringify(body));
  return { name, text: async () => new TextDecoder().decode(bytes), arrayBuffer: async () => bytes.slice().buffer };
};
const pick = (container, files) => fireEvent.change(container.querySelector('input[type=file]'), { target: { files } });
const rowOf = (title) => screen.getByText(title).closest('li');

let broken;
let failing;
beforeEach(() => {
  vi.clearAllMocks();
  broken = new Set();
  failing = new Set();
  apiRequest.mockImplementation(async (url, method, body) => {
    if (method === 'PATCH') return { items: body.ids.map((id) => ({ id, status: body.status })) };
    const { title } = body.sets[0];
    if (failing.has(title)) throw new Error('[TIMEOUT]');
    const bad = broken.has(title);
    const base = {
      ok: !bad, problems: bad ? ['Item 4: two choices read the same.'] : [], warnings: [],
      preview: { subject: 'EE', topic: 'x', questions: { total: 100, new: 90, reused: 10, repeats: 0 }, sets: [{ title, items: 100, minutes: 360 }] },
    };
    return body.dryRun ? base : { ...base, created: 90, sets: [{ id: `id-${title}`, title, items: 100, status: 'draft' }] };
  });
});

describe('readPackFiles', () => {
  it('opens a .zip, skips what isn’t a pack file, and sorts by name', async () => {
    const zip = zipSync({
      'packs/exam-10.pack.json': strToU8(JSON.stringify(pack('Ten'))),
      'packs/exam-2.pack.json': strToU8(JSON.stringify(pack('Two'))),
      'packs/CHANGES.md': strToU8('notes'),
      '__MACOSX/packs/._exam-2.pack.json': strToU8('junk'),
    });
    const found = await readPackFiles([fileOf('all.zip', zip)]);
    expect(found.map((f) => [f.name, f.pack?.sets[0].title])).toEqual([['exam-2.pack.json', 'Two'], ['exam-10.pack.json', 'Ten']]);
  });

  it('gives a reason for a file that is no pack, a bad .zip and an empty one', async () => {
    const found = await readPackFiles([fileOf('a.json', '{'), fileOf('b.json', { format: 'x' }), fileOf('c.zip', 'nope'), fileOf('d.zip', zipSync({ 'x.md': strToU8('hi') }))]);
    expect(found.map((f) => f.error)).toEqual([
      expect.stringMatching(/isn’t valid JSON/), expect.stringMatching(/isn’t a module pack/),
      'This .zip couldn’t be opened.', 'No .json pack in this .zip.',
    ]);
  });
});

describe('PackImport with several packs', () => {
  it('checks each, imports the good ones as drafts, then publishes them in one request', async () => {
    broken.add('EE Exam 2');
    const { container } = render(<PackImport onDone={vi.fn()} />);
    pick(container, [fileOf('1.json', pack('EE Exam 1')), fileOf('2.json', pack('EE Exam 2')), fileOf('3.json', pack('EE Exam 3'))]);
    expect(await screen.findByText('2 packs ready, 1 with problems')).toBeInTheDocument();
    expect(within(rowOf('EE Exam 2')).getByText('two choices read the same.', { exact: false })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Import 2 packs (180 new questions)' }));
    expect(await screen.findByText('Imported 2 packs: 180 new questions, 2 sets. 1 left out.')).toBeInTheDocument();
    const writes = apiRequest.mock.calls.filter(([, m, b]) => m === 'POST' && !b.dryRun);
    expect(writes.map(([, , b]) => [b.sets[0].title, b.publish])).toEqual([['EE Exam 1', false], ['EE Exam 3', false]]);
    expect(apiRequest.mock.calls.filter(([, m]) => m === 'PATCH').map(([, , b]) => b)).toEqual([{ ids: ['id-EE Exam 1', 'id-EE Exam 3'], status: 'published' }]);
    expect(toast.success).toHaveBeenCalledWith('Imported and published.');
  });

  it('keeps them as drafts when Publish is off', async () => {
    const { container } = render(<PackImport onDone={vi.fn()} />);
    pick(container, [fileOf('1.json', pack('A')), fileOf('2.json', pack('B'))]);
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /^Import 2 packs/ }));
    await screen.findByText(/^Imported 2 packs/);
    expect(apiRequest.mock.calls.some(([, m]) => m === 'PATCH')).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('Imported as drafts.');
  });

  it('a check that failed can be run again; a failed publish offers to publish', async () => {
    failing.add('B');
    const { container } = render(<PackImport onDone={vi.fn()} />);
    pick(container, [fileOf('1.json', pack('A')), fileOf('2.json', pack('B'))]);
    expect(await screen.findByText('1 pack ready, 1 not checked')).toBeInTheDocument();
    failing.clear();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('2 packs ready')).toBeInTheDocument();

    const ok = apiRequest.getMockImplementation();
    apiRequest.mockImplementation(async (...a) => { if (a[1] === 'PATCH') throw new Error('[OFFLINE]'); return ok(...a); });
    fireEvent.click(screen.getByRole('button', { name: /^Import 2 packs/ }));
    expect(await screen.findByText(/The sets are in, but still drafts: You’re offline/)).toBeInTheDocument();
    apiRequest.mockImplementation(ok);
    fireEvent.click(screen.getByRole('button', { name: 'Publish them now' }));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Imported and published.'));
    expect(screen.queryByText(/still drafts/)).toBeNull();
  });

  it('says a pack is in already, and publishes one an earlier try left as a draft', async () => {
    const was = { A: 'published', B: 'draft' };
    const usual = apiRequest.getMockImplementation();
    apiRequest.mockImplementation(async (url, method, body) => {
      const res = await usual(url, method, body);
      const title = body.sets?.[0].title;
      if (!was[title]) return res;
      const preview = { ...res.preview, questions: { total: 100, new: 0, reused: 100, repeats: 0 }, sets: [{ ...res.preview.sets[0], already: was[title] }] };
      return { ...res, preview, ...(body.dryRun ? {} : { created: 0 }) };
    });
    const { container } = render(<PackImport onDone={vi.fn()} />);
    pick(container, [fileOf('1.json', pack('A')), fileOf('2.json', pack('B'))]);
    expect(await screen.findByText('1 pack ready, 1 already imported')).toBeInTheDocument();
    expect(within(rowOf('A')).getByText('Already imported')).toBeInTheDocument();
    expect(within(rowOf('B')).getByText(/still a draft/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Import 1 pack/ }));
    await screen.findByText(/^Imported 1 pack/);
    expect(apiRequest.mock.calls.filter(([, m]) => m === 'PATCH').map(([, , b]) => b.ids)).toEqual([['id-B']]);
  });

  it('one pack still opens the full preview', async () => {
    const { container } = render(<PackImport onDone={vi.fn()} />);
    pick(container, [fileOf('1.json', pack('Only'))]);
    expect(await screen.findByRole('heading', { name: /EE · x/ })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Packs' })).toBeNull();
  });
});
