import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ConnectionNotice from './ConnectionNotice';
import { CloudOff } from './ui/icons';

const pack = vi.fn();
vi.mock('../hooks/useOfflinePack', () => ({ useOfflinePack: () => pack() }));

const show = (props) => render(<MemoryRouter><ConnectionNotice {...props} /></MemoryRouter>);
const notice = { label: 'Offline · 3 waiting', short: 'Offline', tone: 'amber', icon: CloudOff };

describe('ConnectionNotice', () => {
  it('shows nothing while all is well, yet still says Online to a screen reader and keeps the saved questions fresh', () => {
    show({ status: { state: 'Online', notice: null } });
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Online');
    expect(screen.getByRole('status')).toHaveClass('sr-only');
    expect(pack).toHaveBeenCalled();
  });

  it('otherwise says what it is in words, and opens Offline & sync', () => {
    show({ status: { state: 'Offline', notice } });
    const link = screen.getByRole('link', { name: /Offline · 3 waiting/ });
    expect(link).toHaveAttribute('href', '/account#offline');
    expect(link.className).toContain('touch-target');
  });

  it('on the narrow rail, shows the short word and names the rest', () => {
    show({ status: { state: 'Online', notice: { ...notice, label: '2 didn’t sync', short: 'Not sent' } }, rail: true });
    // The words on screen are in the name, so a voice user can say them.
    expect(screen.getByRole('link', { name: /Not sent.*2 didn’t sync/ })).toBeInTheDocument();
  });
});
