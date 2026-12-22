import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
let saved;
vi.mock('../../services/userCache', () => ({ readUserCache: () => Promise.resolve(saved), writeUserCache: () => Promise.resolve() }));
const { default: CarryOnLink } = await import('./CarryOnLink');
const { __resetLessonPlaces, leftAt, markCheck, NO_PLACES } = await import('./lessonPlaces');
const EC1 = { subject: 'EE', topic: 'Electric Circuits 1' };
const show = () => render(<MemoryRouter><CarryOnLink /></MemoryRouter>);
beforeEach(() => { saved = null; __resetLessonPlaces(); });

describe('CarryOnLink (Today)', () => {
  it('opens the lesson at the page it was left on, and counts what to look at again', async () => {
    saved = markCheck(leftAt(NO_PLACES, EC1, { id: 's3', name: 'Nodal Analysis' }), EC1, 'Nodal Analysis', 0, true);
    show();
    const link = await screen.findByRole('link', { name: /Carry on: Nodal Analysis · 1 to look at again/ });
    expect(link).toHaveAttribute('href', '/library?tab=lessons&subject=EE&topic=Electric+Circuits+1&at=s3');
  });

  it('nothing for a learner with no lesson under way', async () => {
    const { container } = show();
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });
});
