// While others finish a battle the learner goes elsewhere: when the places are out, that screen
// says so, with the way there; closed or opened, it is gone for good.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Toaster, toast } from 'react-hot-toast';

let results = null;
vi.mock('../hooks/useBattleSocket', () => ({ useBattleSocket: () => ({ results }) }));
const { default: BattleReadyBar } = await import('./BattleReadyBar');
const { useBattleWait } = await import('../store/battleWait');

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
const show = () => render(<MemoryRouter initialEntries={['/practice']}><Toaster /><Where /><BattleReadyBar battleId="ABC123" uid="me" /></MemoryRouter>);
const PLACES = [{ id: 'x', placement: 1 }, { id: 'me', placement: 2 }, { id: 'y', placement: 3 }];

beforeEach(() => {
  act(() => { toast.remove(); });
  localStorage.clear();
  results = null;
  useBattleWait.setState({ wait: null });
  useBattleWait.getState().startWait('ABC123', 'me');
});

describe('BattleReadyBar', () => {
  it('says nothing until the places are out, then takes you to them', async () => {
    const view = show();
    expect(screen.queryByText(/Battle results/)).not.toBeInTheDocument();
    results = PLACES;
    view.rerender(<MemoryRouter initialEntries={['/practice']}><Toaster /><Where /><BattleReadyBar battleId="ABC123" uid="me" /></MemoryRouter>);
    expect(await screen.findByText('Battle results are in: you came 2nd of 3.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'See places' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/battle/ABC123');
    expect(useBattleWait.getState().wait).toBeNull();
    expect(localStorage.getItem('ree-battle-wait')).toBeNull();
  });

  it('can be closed, and is put away with the screen it was on (an exam starting)', async () => {
    results = PLACES;
    const view = show();
    await screen.findByText(/you came 2nd/);
    expect(JSON.parse(localStorage.getItem('ree-battle-wait'))).toMatchObject({ battleId: 'ABC123', uid: 'me' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(useBattleWait.getState().wait).toBeNull();
    const dismiss = vi.spyOn(toast, 'dismiss');
    view.unmount();
    await waitFor(() => expect(dismiss).toHaveBeenCalledWith('battle-ready'));
  });

  it('another battle’s places don’t end the wait for this one', () => {
    useBattleWait.getState().endWait('OTHER1');
    expect(useBattleWait.getState().wait.battleId).toBe('ABC123');
  });
});
