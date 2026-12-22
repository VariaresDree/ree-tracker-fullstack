// Library › Handouts folder tiles used to open only on a mouse click: the tile
// was a div with an onClick, so a keyboard or switch user could not get into a
// folder at all. The name is now a focusable button-role control inside the
// tile (a span, not a <button>: Firefox won't start a drag on a button, and
// admins drag folders by their names).
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const navigateToFolder = vi.fn();
const reload = vi.fn();
const crumbs = [{ id: 'root', name: 'Handouts' }];
let hookState = {};
vi.mock('./useFileManager', () => ({
  useFileManager: () => ({
    folders: [{ id: 'f1', name: 'Power Systems notes', parentId: 'root' }],
    materials: [],
    currentFolderId: 'root',
    breadcrumbs: crumbs,
    isUploading: false,
    dragOverFolderId: null,
    navigateToFolder,
    navigateToBreadcrumb: vi.fn(),
    createFolder: vi.fn(),
    uploadAndCommitMaterial: vi.fn(),
    addMaterialRecord: vi.fn(),
    deleteItem: vi.fn(),
    renameItem: vi.fn(),
    moveItem: vi.fn(),
    handleDragStart: vi.fn(),
    handleDragOver: vi.fn(),
    handleDragLeave: vi.fn(),
    handleDrop: vi.fn(),
    isLoading: false,
    loadError: null,
    reload,
    ...hookState,
  }),
}));

const { default: CloudVaultTab } = await import('./CloudVaultTab');

describe('Handouts folders', () => {
  it('a folder opens from the keyboard with Enter or Space, once per press', () => {
    render(<CloudVaultTab currentUser={{ uid: 'u1' }} isAdmin={false} onViewMaterial={vi.fn()} />);
    const open = screen.getByRole('button', { name: 'Open folder Power Systems notes' });
    open.focus();
    expect(open).toHaveFocus();
    fireEvent.keyDown(open, { key: 'Enter' });
    expect(navigateToFolder).toHaveBeenCalledTimes(1);
    expect(navigateToFolder).toHaveBeenCalledWith('f1', 'Power Systems notes');
    fireEvent.keyDown(open, { key: ' ' });
    expect(navigateToFolder).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(open, { key: 'a' });
    expect(navigateToFolder).toHaveBeenCalledTimes(2);
  });

  it('inside a folder the path shows, with touch-sized buttons; at the top there is nowhere to go back to', () => {
    const tab = <CloudVaultTab currentUser={{ uid: 'u1' }} isAdmin={false} onViewMaterial={vi.fn()} />;
    const { rerender } = render(tab);
    expect(screen.queryByRole('button', { name: 'Handouts' })).not.toBeInTheDocument();
    crumbs.push({ id: 'f1', name: 'Power Systems notes' });
    rerender(<CloudVaultTab currentUser={{ uid: 'u1' }} isAdmin={false} onViewMaterial={vi.fn()} />);
    const top = screen.getByRole('button', { name: 'Handouts' });
    expect(top.className).toMatch(/pointer-coarse:min-h-11/);
    // Going to the top removes the path, so the keyboard's place moves to the heading.
    top.focus();
    fireEvent.click(top);
    crumbs.pop();
    rerender(<CloudVaultTab currentUser={{ uid: 'u1' }} isAdmin={false} onViewMaterial={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Handouts' })).toHaveFocus();
  });
});

describe('Handouts states', () => {
  const renderTab = () => render(<CloudVaultTab currentUser={{ uid: 'u1' }} isAdmin={false} onViewMaterial={vi.fn()} />);

  it('a failed load is an error with Try again, not "This folder is empty"', () => {
    hookState = { folders: [], loadError: 'failed' };
    renderTab();
    expect(screen.getByText("Couldn't load the handouts")).toBeInTheDocument();
    expect(screen.queryByText('This folder is empty')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalled();
  });

  it('offline says it needs a connection', () => {
    hookState = { folders: [], loadError: 'offline' };
    renderTab();
    expect(screen.getByText('Handouts need a connection')).toBeInTheDocument();
  });

  it('the first load shows a skeleton', () => {
    hookState = { folders: [], isLoading: true };
    renderTab();
    expect(screen.getByRole('status')).toHaveTextContent('Loading the handouts');
  });

  it('the sort control is labelled', () => {
    hookState = {};
    renderTab();
    expect(screen.getByLabelText('Sort files')).toBeInTheDocument();
  });
});
