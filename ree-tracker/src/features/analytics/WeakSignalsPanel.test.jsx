import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import WeakSignalsPanel from './WeakSignalsPanel';

vi.mock('../../components/SmartText', () => ({ default: ({ text }) => <span data-testid="smart">{text}</span> }));

// Where the panel navigated, as rendered by the landing route (a component
// assigning to a module variable trips react-hooks/globals).
function Probe() {
  const l = useLocation();
  return <div>landed<pre data-testid="loc">{JSON.stringify({ pathname: l.pathname, search: l.search, state: l.state })}</pre></div>;
}
const lastLocation = () => JSON.parse(screen.getByTestId('loc').textContent);

const renderPanel = (data) => render(
  <MemoryRouter>
    <Routes>
      <Route path="/" element={<WeakSignalsPanel data={data} />} />
      <Route path="/practice" element={<Probe />} />
      <Route path="/library" element={<Probe />} />
    </Routes>
  </MemoryRouter>,
);

const DATA = {
  blindSpots: [{ topic: 'Protection', subject: 'EE', topicId: 't-p', confidentMisses: 6, attempts: 12, rate: 0.5 }],
  timeSinks: [{ topic: 'Power Systems', subject: 'EE', topicId: null, attempts: 9, medianSecs: 245 }],
  recentConfidentMisses: [{ questionId: 'q1', subject: 'EE', subtopic: 'Protection', answeredAt: '2026-10-01T00:00:00Z', text: 'Relay coordination…' }],
};

describe('WeakSignalsPanel', () => {
  it('lists blind spots and time sinks with what makes them so', () => {
    renderPanel(DATA);
    expect(screen.getByText(/6 confident misses in 12 \(50%\)/)).toBeInTheDocument();
    expect(screen.getByText(/median 4m 05s per item/)).toBeInTheDocument();
    expect(screen.getByText('Relay coordination…')).toBeInTheDocument();
  });

  it('"Fix this" starts a blind-spot drill on that topic', () => {
    renderPanel(DATA);
    // Quiet, so the drill at the top of the page is the one filled button.
    expect(screen.getByRole('button', { name: 'Fix this: Protection' }).className).not.toMatch(/--btn-ink/);
    fireEvent.click(screen.getByRole('button', { name: 'Fix this: Protection' }));
    expect(lastLocation().pathname).toBe('/practice');
    expect(lastLocation().state.preset).toMatchObject({ source: 'smart-drill', drillMode: 'blind-spot', drillTopicId: 't-p' });
  });

  it('a time sink opens that topic\u2019s formula cards', () => {
    renderPanel(DATA);
    fireEvent.click(screen.getByRole('button', { name: 'Formula cards' }));
    expect(lastLocation().pathname + lastLocation().search).toBe('/library?tab=formulas');
    // At the topic itself, not a search for its name.
    expect(lastLocation().state).toEqual({ subject: 'EE', topic: 'Power Systems', kind: 'formula' });
  });

  it('a recent confident miss renders through SmartText and drills its topic', () => {
    renderPanel(DATA);
    expect(screen.getByTestId('smart')).toHaveTextContent('Relay coordination…');
    fireEvent.click(screen.getByRole('button', { name: 'Drill Protection' }));
    expect(lastLocation().state.preset).toMatchObject({ source: 'smart-drill', drillMode: 'blind-spot', drillTopic: 'Protection', drillSubject: 'EE' });
  });

  it('explains what it tracks when there is nothing yet', () => {
    renderPanel({ blindSpots: [], timeSinks: [], recentConfidentMisses: [] });
    expect(screen.getByText('No blind spots or time sinks yet')).toBeInTheDocument();
  });

  // It said "None — your confident answers are holding up" above a list of
  // questions just answered confidently and wrong.
  it('with confident misses but no topic that has enough of them, says so, and links to Confidence', () => {
    renderPanel({ ...DATA, blindSpots: [] });
    expect(screen.queryByText(/holding up/)).toBeNull();
    expect(screen.getByText(/No topic has enough of these yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /How sure you were/ })).toHaveAttribute('href', '/progress?tab=weak-spots&view=confidence');
  });

  it('without time sinks, one line says so in place of a card', () => {
    renderPanel({ ...DATA, timeSinks: [] });
    expect(screen.getByText(/No time sinks: every topic is inside the board’s 3-minute pace/)).toBeInTheDocument();
    expect(screen.queryByText('Time sinks')).toBeNull();
  });

  it('with none at all, says the confident answers are holding up', () => {
    renderPanel({ ...DATA, blindSpots: [], recentConfidentMisses: [] });
    expect(screen.getByText(/holding up/)).toBeInTheDocument();
  });
});
