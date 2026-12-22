// "Which mode do I use?": the four ways to study, with where to start.
import { describe, it, expect } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ModeGuide, { AboutModes } from './ModeGuide';
import { MODES, startingMode } from './modes';

const renderGuide = (props) => render(<MemoryRouter><ModeGuide {...props} /></MemoryRouter>);

describe('ModeGuide', () => {
  it('lists the four modes, each linking to where it starts', () => {
    renderGuide({ start: 'mock' });
    expect(screen.getByRole('heading', { level: 2, name: 'Ways to study' })).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/practice', '/exams?tab=mock', '/exams?tab=gauntlet', '/exams?tab=battles']);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(MODES.map((m) => m.name));
    expect(screen.getByText(/Not passing one locks the Gauntlet for 12 hours/)).toBeInTheDocument();
  });

  it('marks the one to start with', () => {
    renderGuide({ start: 'mock' });
    const mock = screen.getByRole('link', { name: /Mock board/ });
    expect(within(mock).getByText('Start here')).toBeInTheDocument();
    expect(screen.getAllByText('Start here')).toHaveLength(1);
  });
});

// It was a folded "Which mode do I use?" bar on Practice and Exams.
describe('AboutModes', () => {
  const open = (here) => {
    render(<MemoryRouter><AboutModes here={here} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Ways to study' }));
    return within(screen.getByRole('dialog', { name: 'Ways to study' }));
  };

  it('opens a sheet with the four, the one you’re on marked and not a link to itself', () => {
    const sheet = open('practice');
    expect(sheet.getByText(/Once a week or so, sit a mock board/)).toBeInTheDocument();
    expect(sheet.getByText('You’re here')).toBeInTheDocument();
    expect(sheet.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/exams?tab=mock', '/exams?tab=gauntlet', '/exams?tab=battles']);
  });

  it('closes when you go to one', () => {
    fireEvent.click(open('mock').getByRole('link', { name: /Gauntlet/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('startingMode', () => {
  it('starts below 60% with Practice, under the 70% pass mark with a Mock board, above it with the Gauntlet', () => {
    expect(startingMode(45)).toBe('practice');
    expect(startingMode(59.9)).toBe('practice');
    expect(startingMode(60)).toBe('mock');
    expect(startingMode(69.9)).toBe('mock');
    expect(startingMode(70)).toBe('gauntlet');
    expect(startingMode(null)).toBe('practice');
  });
});
