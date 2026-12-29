// The hub pages of the 2026-10 reorganization: Exams, the learner Library and
// Admin. Their tabs live in ?tab=; heavy children are mocked so these tests
// pin the wiring, not the children.
import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, useLocation, useSearchParams } from 'react-router-dom';
import { expectNoSkippedLevels } from '../test/headings';

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('../services/dbQueries', async (original) => ({ ...(await original()), apiRequest }));
vi.mock('../features/admin/learners/LearnersPanel', () => ({ default: () => <p>learners</p> }));
vi.mock('../features/admin/learners/ProfilesPanel', () => ({ default: () => <p>profiles</p> }));
vi.mock('../features/exams/GauntletTab', () => ({ default: () => <p>exams:gauntlet</p> }));
vi.mock('../features/assigned-exams/AssignedExamsTab', () => ({ default: () => <p>exams:assigned</p> }));
const listAssignedBoard = vi.hoisted(() => vi.fn(async () => ({ items: [], seenAt: '2026-12-10T00:00:00Z' })));
const markAssignedSeen = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../features/assigned-exams/assignedExamsApi', () => ({
    listAssignedBoard, markAssignedSeen, badgeSeenAt: (board) => board.seenAt,
}));
vi.mock('../features/exams/BattlesTab', () => ({ default: () => <p>exams:battles</p> }));
vi.mock('../components/MockBoardAnalytics', () => ({ default: () => <p>past-sittings</p> }));
vi.mock('../features/paper-sets/PaperSetsTab', () => ({ default: () => <section><h2>Paper sets</h2><p>exams:paper</p></section> }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' }, isAdmin: false }) }));
vi.mock('../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => true }));
vi.mock('../features/reference/ReferenceBrowser', () => ({
    default: ({ initialSearch, initialKind }) => <p>formula-cards search={initialSearch} kind={initialKind}</p>,
}));
vi.mock('../features/materials/CloudVaultTab', () => ({
    default: ({ isAdmin, onViewMaterial, openMaterialId }) => (
        <div>
            <p>handouts admin={String(isAdmin)} open={String(openMaterialId)}</p>
            <button type="button" onClick={() => onViewMaterial({ id: 'm1', name: 'AC notes', type: 'pdf', url: 'x' })}>open m1</button>
        </div>
    ),
}));
vi.mock('../features/materials/MaterialViewer', () => ({ default: ({ material, onClose }) => <div><p>viewing {material.name}</p><button type="button" onClick={onClose}>close viewer</button></div> }));
vi.mock('../features/vault/BookmarkVaultTab', () => ({ default: () => <p>bookmarks</p> }));
vi.mock('../features/notebook/NotebookTab', () => ({ default: () => <section><h2>Notebook</h2><p>notebook</p></section> }));
vi.mock('../features/quiz-launcher/QuizLauncherTab', () => ({ default: () => <p>quizzes</p> }));
vi.mock('../features/conversion/ConversionTab', () => ({ default: () => <p>conversion</p> }));
vi.mock('../features/my-files/MyFilesTab', () => ({ default: () => <p>files</p> }));
vi.mock('../features/lessons/LessonsTab', () => ({ default: () => <section><h2>Lessons</h2><p>lessons</p></section> }));
vi.mock('../features/library-home/LibraryHome', async () => { const { Link } = await import('react-router-dom'); return { default: () => <><p>library-home</p><Link id="library-tile-notebook" to="/library?tab=notebook" state={{ fromFront: true }}>section notebook</Link></> }; });
vi.mock('../features/links/LinksTab', () => ({ default: ({ embedded }) => <><h2>{embedded ? 'Your links' : 'Links'}</h2><p>links</p></> }));
vi.mock('./admin/QuestionBank', () => ({ default: () => <p>question-bank</p> }));
vi.mock('../features/assigned-exams/admin/AssignedExamsAdmin', () => ({ default: function Exams() {
    const [, setParams] = useSearchParams();
    return <><p>assigned-exams</p><button type="button" onClick={() => setParams({ tab: 'exams', exam: 'new' })}>build</button><button type="button" onClick={() => setParams({ tab: 'exams' })}>close builder</button></>;
} }));
vi.mock('../features/analytics/ExplanationReview', () => ({ default: () => <p>explanation-review</p> }));
vi.mock('../features/reference/ReferenceAdminV2', () => ({ default: () => <p>reference-admin</p> }));

const { default: Exams } = await import('./Exams');
const { default: Library } = await import('./Library');
const { default: Admin } = await import('./admin/Admin');

function UrlProbe() { const l = useLocation(); return <p data-testid="url">{l.pathname + l.search}</p>; }
const at = (entry, Page) => render(<MemoryRouter initialEntries={[entry]}><Page /><UrlProbe /></MemoryRouter>);

describe('Exams', () => {
    it('opens on the mock board, each format linking to its setup', () => {
        at('/exams', Exams);
        expect(screen.getByRole('heading', { level: 1, name: 'Exams' })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /mock board/i })).toHaveAttribute('aria-selected', 'true');
        const setups = screen.getAllByRole('link', { name: /set up/i }).map((a) => a.getAttribute('href'));
        expect(setups).toEqual([
            // The short mock leads (the tab's hero), then the board itself and what's closest to it.
            '/simulator?profile=short', '/simulator?profile=prc_full', '/simulator?profile=prc_blended',
            '/simulator?profile=prc_subject', '/simulator?profile=custom',
        ]);
    });

    it.each(['assigned', 'gauntlet', 'battles', 'paper'])('?tab=%s shows that section', async (tab) => {
        at(`/exams?tab=${tab}`, Exams);
        expect(await screen.findByText(`exams:${tab}`)).toBeInTheDocument();
    });

    it.each(['mock', 'gauntlet', 'battles', 'history', 'paper'])('?tab=%s: headings step down from the h1', async (tab) => {
        const { container } = at(`/exams?tab=${tab}`, Exams);
        if (tab !== 'mock') await screen.findByText(tab === 'history' ? 'past-sittings' : `exams:${tab}`);
        expectNoSkippedLevels(container);
    });

    const SEEN = '2026-12-10T00:00:00Z';
    const posted = (id, publishedAt, over = {}) => ({ id, mine: null, availability: 'open', publishedAt, ...over });
    const board = () => ({
        seenAt: SEEN,
        items: [
            posted('a', '2026-12-12T00:00:00Z'), posted('b', '2026-12-13T00:00:00Z'),
            posted('old', '2026-12-01T00:00:00Z'), posted('c', '2026-12-12T00:00:00Z', { mine: { attempts: 1 } }),
            posted('d', '2026-12-12T00:00:00Z', { availability: 'locked' }),
        ],
    });

    it('Assigned says how many posted exams are new to this learner', async () => {
        markAssignedSeen.mockClear();
        listAssignedBoard.mockResolvedValueOnce(board());
        at('/exams', Exams);
        expect(await screen.findByRole('tab', { name: 'Assigned 2 new' })).toBeInTheDocument();
        expect(markAssignedSeen).not.toHaveBeenCalled();
    });

    it('opening Assigned clears the badge and marks the list seen', async () => {
        markAssignedSeen.mockClear();
        listAssignedBoard.mockResolvedValue(board());
        at('/exams?tab=assigned', Exams);
        expect(await screen.findByRole('tab', { name: 'Assigned' })).toBeInTheDocument();
        await waitFor(() => expect(markAssignedSeen).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole('tab', { name: /Assigned \d+ new/ })).not.toBeInTheDocument();
        listAssignedBoard.mockResolvedValue({ items: [], seenAt: SEEN });
    });

    it('a failed mark-seen does not break the page', async () => {
        markAssignedSeen.mockClear();
        markAssignedSeen.mockRejectedValueOnce(new Error('offline'));
        listAssignedBoard.mockResolvedValue(board());
        at('/exams?tab=assigned', Exams);
        await waitFor(() => expect(markAssignedSeen).toHaveBeenCalledTimes(1));
        expect(await screen.findByText('exams:assigned')).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Assigned' })).toBeInTheDocument();
        listAssignedBoard.mockResolvedValue({ items: [], seenAt: SEEN });
    });

    it('?tab=rankings lands on the Leaderboard', () => {
        at('/exams?tab=rankings', Exams);
        expect(screen.getByTestId('url')).toHaveTextContent(/^\/leaderboard$/);
    });

    it('Leaderboard is in the nav only: no tab and no link on the Exams page', () => {
        at('/exams', Exams);
        expect(within(screen.getByRole('tablist')).queryByRole('tab', { name: /rankings|leaderboard/i })).toBeNull();
        expect(screen.queryByRole('link', { name: /rankings|leaderboard/i })).toBeNull();
    });

    it('arrow keys along the tabs never leave the page', () => {
        at('/exams?tab=battles', Exams);
        fireEvent.keyDown(screen.getByRole('tab', { name: 'Battles' }), { key: 'ArrowRight' });
        expect(screen.getByTestId('url')).toHaveTextContent(/^\/exams\?tab=history$/);
    });

    it('past sittings (the mock-board ledger, from the old dashboard) is its own tab', async () => {
        at('/exams?tab=history', Exams);
        const tabs = within(screen.getByRole('tablist')).getAllByRole('tab').map((t) => t.textContent);
        expect(tabs).toEqual(['Mock board', 'Assigned', 'Gauntlet', 'Battles', 'Past sittings', 'Paper sets']);
        expect(await screen.findByText('past-sittings')).toBeInTheDocument();
    });

    it('an info button beside the title says what each way to study is for', () => {
        at('/exams?tab=gauntlet', Exams);
        fireEvent.click(screen.getByRole('button', { name: 'Ways to study' }));
        const sheet = within(screen.getByRole('dialog', { name: 'Ways to study' }));
        expect(sheet.queryByRole('link', { name: /Gauntlet/ })).toBeNull(); // here already
        expect(sheet.getByRole('link', { name: /^Practice/ })).toBeInTheDocument();
    });

    it('paper sets (printed mock boards, their scanned sheets and results) is its own tab', async () => {
        at('/exams?tab=paper', Exams);
        expect(screen.getByRole('tab', { name: /paper sets/i })).toHaveAttribute('aria-selected', 'true');
        expect(await screen.findByText('exams:paper')).toBeInTheDocument();
    });
});

describe('Library (learner)', () => {
    it('opens on its front page, and a section from it starts at its own tab', async () => {
        at('/library', Library);
        expect(screen.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
        fireEvent.click(screen.getByRole('link', { name: 'section notebook' }));
        expect(await screen.findByText('notebook')).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Notebook' })).toHaveFocus();
        // All is the front page's plain address, whatever the section had in its own.
        fireEvent.click(screen.getByRole('tab', { name: 'All' }));
        expect(await screen.findByText('library-home')).toBeInTheDocument();
        expect(screen.getByTestId('url')).toHaveTextContent(/^\/library$/);
    });

    it('tapping Formula cards again stays there, after a link that named no tab', () => {
        at({ pathname: '/library', state: { search: 'Ohm' } }, Library);
        fireEvent.click(screen.getByRole('tab', { name: 'Formula cards' }));
        expect(screen.getByTestId('url')).toHaveTextContent(/^\/library\?tab=formulas$/);
    });

    it('a section picked while searching is a step, so Back returns to the search', async () => {
        window.history.replaceState(null, '', '/library?q=ohm');
        const before = window.history.length;
        render(<BrowserRouter><Library /><UrlProbe /></BrowserRouter>);
        fireEvent.click(screen.getByRole('tab', { name: 'Notebook' }));
        await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent(/^\/library\?tab=notebook$/));
        expect(window.history.length).toBe(before + 1);
    });

    it.each([['?material=m1', '?material=m1&tab=handouts'], ['?folder=f1', '?folder=f1&tab=handouts'], ['?tab=links', '?tab=handouts&view=links'], ['?view=links', '?view=links&tab=handouts']])('an address from before the front page, %s, still opens Handouts', async (old, now) => {
        at(`/library${old}`, Library);
        expect(await screen.findByText(/handouts admin=false/)).toBeInTheDocument();
        expect(screen.getByTestId('url')).toHaveTextContent(`/library${now}`);
    });

    it('Lessons has its own tab, and opens from a link', async () => {
        at('/library?tab=lessons', Library);
        expect(screen.getByRole('tab', { name: /^Lessons/, selected: true })).toBeInTheDocument();
        expect(await screen.findByText('lessons')).toBeInTheDocument();
    });

    it('Handouts, with your own links under them', async () => {
        at('/library?tab=handouts', Library);
        expect(await screen.findByText(/handouts admin=false/)).toBeInTheDocument();
        expect(await screen.findByRole('heading', { name: 'Your links' })).toBeInTheDocument();
    });

    it('the old Links tab lands on Handouts, at your links', async () => {
        at('/library?tab=links', Library);
        expect(screen.getByRole('tab', { name: /^Handouts/ })).toHaveAttribute('aria-selected', 'true');
        expect(await screen.findByRole('heading', { name: 'Your links' })).toBeInTheDocument();
    });

    it('a deep link into the formula cards with no tab still opens them', () => {
        at({ pathname: '/library', state: { subject: 'EE', topic: 'Machines' } }, Library);
        expect(screen.getByRole('tab', { name: /^Formula cards/ })).toHaveAttribute('aria-selected', 'true');
    });

    it('units and tools has its own tab, and opens from a link', async () => {
        at('/library?tab=conversion', Library);
        expect(screen.getByRole('tab', { name: /Units and tools/, selected: true })).toBeInTheDocument();
        expect(await screen.findByText('conversion')).toBeInTheDocument();
    });

    it('opens formula cards from an old /materials deep link, keeping its search', async () => {
        at({ pathname: '/library', search: '?tab=formulas', state: { search: 'Ohm', kind: 'formula' } }, Library);
        expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toBeInTheDocument();
        expect(await screen.findByText('formula-cards search=Ohm kind=formula')).toBeInTheDocument();
    });

    it('handouts are read-only, and there is no admin tab', async () => {
        at('/library?tab=handouts', Library);
        expect(await screen.findByText(/handouts admin=false/)).toBeInTheDocument();
        const tabs = within(screen.getByRole('tablist')).getAllByRole('tab').map((t) => t.textContent);
        expect(tabs).toEqual(['All', 'Handouts', 'My files', 'Quizzes', 'Lessons', 'Formula cards', 'Units and tools', 'Notebook', 'Bookmarks']);
    });
});

// Nine tabs: a phone showed two to four of them, and a 1,280 px window seven.
describe('Library in a window too narrow for its row', () => {
    const media = window.matchMedia;
    beforeEach(() => { window.matchMedia = (query) => ({ matches: query === '(max-width: 1279px)', media: query, addEventListener() {}, removeEventListener() {} }); });
    afterEach(() => { window.matchMedia = media; });

    it('has no row: a section opens from the front page, and All of Library goes back to its tile', async () => {
        const { container } = at('/library', Library);
        expect(screen.queryByRole('tablist')).toBeNull();
        expect(screen.queryByRole('link', { name: 'All of Library' })).toBeNull();
        fireEvent.click(screen.getByRole('link', { name: 'section notebook' }));
        expect(await screen.findByText('notebook')).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'Library: Notebook' })).toHaveFocus();
        expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toHaveClass('sr-only');
        expectNoSkippedLevels(container);
        fireEvent.click(screen.getByRole('link', { name: 'All of Library' }));
        expect(await screen.findByText('library-home')).toBeInTheDocument();
        expect(screen.getByTestId('url')).toHaveTextContent(/^\/library$/);
        expect(screen.getByRole('link', { name: 'section notebook' })).toHaveFocus();
    });

    it('a link straight to a section has the way to the rest too', async () => {
        at('/library?tab=bookmarks', Library);
        expect(await screen.findByText('bookmarks')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('link', { name: 'All of Library' }));
        expect(await screen.findByText('library-home')).toBeInTheDocument();
    });
});

describe('Library headings', () => {
    // Each tab's own panel is mocked here; the real Notebook, Bookmarks and
    // formula-card panels check their outlines in their own tests.
    it.each(['handouts', 'files', 'quizzes', 'lessons', 'formulas', 'conversion', 'notebook', 'bookmarks'])('?tab=%s: headings step down from the h1', async (tab) => {
        const { container } = at(`/library?tab=${tab}`, Library);
        if (tab === 'quizzes' || tab === 'conversion' || tab === 'files' || tab === 'lessons') await screen.findByText(tab);
        if (tab === 'handouts') await screen.findByText('links');
        expectNoSkippedLevels(container);
    });
});

describe('Library handout viewer', () => {
    it('an open handout is in the URL, and closing it goes back to the list', async () => {
        at('/library?tab=handouts', Library);
        fireEvent.click(await screen.findByRole('button', { name: 'open m1' }));
        expect(await screen.findByText('viewing AC notes')).toBeInTheDocument();
        // Over the list, not instead of it: that's what keeps the folder and scroll.
        expect(screen.getByText(/handouts admin=false/)).toBeInTheDocument();
        expect(screen.getByTestId('url')).toHaveTextContent('material=m1');
        fireEvent.click(screen.getByRole('button', { name: 'close viewer' }));
        expect(screen.getByText(/handouts admin=false/)).toBeInTheDocument();
        expect(screen.getByTestId('url')).not.toHaveTextContent('material=');
    });

    it('a link with ?material= asks the handouts list to open it', async () => {
        at('/library?tab=handouts&material=m7', Library);
        expect(await screen.findByText('handouts admin=false open=m7')).toBeInTheDocument();
    });
});

describe('Admin', () => {
    const NEEDS = { counts: { reports: 2, profiles: 0, questions: 0, cards: 0, explanations: 0, keyChecks: 5, errors: 0, nights: 1, active: 4, quiet: 18, newlyQuiet: 0 }, jobs: [] };
    beforeEach(() => { apiRequest.mockReset(); apiRequest.mockResolvedValue(NEEDS); });

    it('opens on what needs you, then every screen in three groups', async () => {
        const { container } = at('/admin', Admin);
        expect(screen.getByRole('heading', { level: 1, name: 'Admin' })).toBeInTheDocument();
        expect(await screen.findByRole('link', { name: /^2 questions reported by learners/ })).toHaveAttribute('href', '/admin?tab=questions&view=reports');
        expect(screen.getByRole('link', { name: /^5 signs of a wrong key/ })).toHaveAttribute('href', '/admin?tab=questions&view=fix');
        const names = (group) => within(screen.getByRole('region', { name: group })).getAllByRole('link').map((a) => a.getAttribute('href'));
        expect(names('Content')).toEqual(['questions', 'explanations', 'references', 'handouts', 'syllabus'].map((t) => `/admin?tab=${t}`));
        expect(names('Class')).toEqual(['/admin?tab=learners', '/admin?tab=exams']);
        expect(names('System')).toEqual(['/admin?tab=health', '/admin?tab=ai']);
        expect(screen.getByRole('link', { name: /^Question bank .* 7 waiting$/ })).toBeInTheDocument();
        expect(screen.getByText('4 active this week, 18 quiet')).toBeInTheDocument();
        expect(screen.queryByText('question-bank')).toBeNull();
        expectNoSkippedLevels(container);
    });

    it('opened by a link, Admin leads to the front page and Back doesn’t return to it', async () => {
        at('/admin?tab=questions&view=reports', Admin);
        fireEvent.click(await screen.findByRole('tab', { name: 'Handouts' }));
        expect(screen.getByTestId('url')).toHaveTextContent(/^\/admin\?tab=handouts$/); // not the last screen's view
        fireEvent.click(screen.getByRole('link', { name: 'Admin' }));
        expect(await screen.findByText('What needs you')).toBeInTheDocument();
    });

    it('leaves an exam being built alone: its own tab does nothing, and only its own Back is there', async () => {
        at('/admin?tab=exams&exam=new', Admin);
        fireEvent.click(await screen.findByRole('tab', { name: 'Assigned exams' }));
        expect(screen.getByTestId('url')).toHaveTextContent('/admin?tab=exams&exam=new');
        expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
    });

    it('‹ Admin goes back to the front page it came from, however deep it went', async () => {
        window.history.replaceState(null, '', '/admin');
        const start = window.history.length;
        render(<BrowserRouter><Admin /><UrlProbe /></BrowserRouter>);
        fireEvent.click(await screen.findByRole('link', { name: /^Assigned exams/ }));
        fireEvent.click(await screen.findByRole('button', { name: 'build' }));
        fireEvent.click(await screen.findByRole('button', { name: 'close builder' }));
        const from = window.history.state.idx;
        fireEvent.click(screen.getByRole('link', { name: 'Admin' }));
        expect(await screen.findByText('What needs you')).toBeInTheDocument();
        expect(from).toBe(3);
        expect(window.history.state.idx).toBe(0);
        expect(window.history.length).toBe(start + 3);
    });

    it('a reported profile opens on Profiles, one tap from who’s studying', async () => {
        at('/admin?tab=learners&view=profiles', Admin);
        expect(await screen.findByText('profiles')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('radio', { name: 'Who’s studying' }));
        expect(await screen.findByText('learners')).toBeInTheDocument();
    });

    it('says so when nothing is waiting', async () => {
        apiRequest.mockResolvedValue({ counts: { ...NEEDS.counts, reports: 0, keyChecks: 0 }, jobs: [] });
        at('/admin', Admin);
        expect(await screen.findByText('Nothing is waiting for you.')).toBeInTheDocument();
    });

    it('still opens every screen when it can’t be checked, and tries again', async () => {
        apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]'));
        at('/admin', Admin);
        const again = await screen.findByRole('button', { name: 'Try again' });
        expect(screen.getByRole('link', { name: /^Question bank/ })).toBeInTheDocument();
        fireEvent.click(again);
        expect(await screen.findByRole('link', { name: /^2 questions reported/ })).toBeInTheDocument();
    });

    it('a screen has its own group’s tabs, and one step back to the front page', async () => {
        at('/admin', Admin);
        fireEvent.click(await screen.findByRole('link', { name: /^Learners/ }));
        expect(screen.getByRole('heading', { level: 1, name: 'Class' })).toBeInTheDocument();
        expect(within(screen.getByRole('tablist')).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Learners', 'Assigned exams']);
        expect(screen.getByRole('group', { name: 'Class' })).toHaveFocus();
        fireEvent.click(screen.getByRole('tab', { name: 'Assigned exams' }));
        expect(await screen.findByText('assigned-exams')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('link', { name: 'Admin' }));
        await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent(/^\/admin$/));
        expect(await screen.findByText('What needs you')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /^Assigned exams/ })).toHaveFocus();
    });

    it('?tab=exams gives the assigned exams', async () => {
        at('/admin?tab=exams', Admin);
        expect(await screen.findByText('assigned-exams')).toBeInTheDocument();
    });

    it('?tab=handouts gives the editable handouts', async () => {
        at('/admin?tab=handouts', Admin);
        expect(await screen.findByText(/handouts admin=true/)).toBeInTheDocument();
    });
});
