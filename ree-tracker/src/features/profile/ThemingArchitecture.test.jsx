import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { axe } from 'vitest-axe';
import ThemingArchitecture from './ThemingArchitecture';
import { DEFAULT_LOOK } from '../../theme/applyAppearance';
import { BACKGROUNDS } from '../../theme/backgrounds';
import { THEMES } from '../../theme/themeList';

const show = (over = {}) => {
  const props = { theme: 'dark', setTheme: vi.fn(), look: DEFAULT_LOOK, setLook: vi.fn(), ...over };
  return { ...props, ...render(<ThemingArchitecture {...props} />) };
};

describe('Settings › Look', () => {
  it('shows every theme in a group, each in its own colours', async () => {
    const { setTheme, container } = show();
    const themes = within(screen.getByRole('radiogroup', { name: 'Theme' }));
    expect(themes.getAllByRole('radio')).toHaveLength(THEMES.length);
    expect(['Dark', 'Light', 'Colourful'].map((name) => within(themes.getByRole('group', { name })).getAllByRole('radio').length)).toEqual([4, 4, 8]);
    expect(themes.getByRole('radio', { name: 'Original' })).toBeChecked();
    expect(themes.getByRole('radio', { name: 'Ocean' }).querySelector('[data-theme="ocean"]')).not.toBeNull();
    fireEvent.click(themes.getByRole('radio', { name: 'High contrast' }));
    expect(setTheme).toHaveBeenCalledWith('contrast');
    expect((await axe(container)).violations).toEqual([]);
  });

  it('a pattern goes with its own CSS, and the theme’s own puts it back', () => {
    const { setLook } = show({ look: { ...DEFAULT_LOOK, background: 'waves', vars: {} } });
    const patterns = within(screen.getByRole('radiogroup', { name: 'Pattern' }));
    expect(patterns.getByRole('radio', { name: 'Waves' })).toBeChecked();
    fireEvent.click(patterns.getByRole('radio', { name: 'Capiz windows' }));
    expect(setLook).toHaveBeenCalledWith({ background: 'capiz', vars: BACKGROUNDS.find((b) => b.id === 'capiz').vars });
    fireEvent.click(patterns.getByRole('radio', { name: /The theme’s own/ }));
    expect(setLook).toHaveBeenLastCalledWith({ background: null, vars: null });
  });

  it('is one stop for the Tab key, and the arrows move and pick', () => {
    const { setTheme } = show({ theme: 'midnight' });
    const themes = within(screen.getByRole('radiogroup', { name: 'Theme' })).getAllByRole('radio');
    expect(themes.filter((r) => r.tabIndex === 0).map((r) => r.textContent)).toEqual(['Midnight']);
    themes[1].focus();
    fireEvent.keyDown(themes[1], { key: 'ArrowRight' });
    expect(themes[2]).toHaveFocus();
    expect(setTheme).toHaveBeenLastCalledWith('slate');
    themes[0].focus();
    fireEvent.keyDown(themes[0], { key: 'ArrowLeft' });
    expect(themes.at(-1)).toHaveFocus();
  });

  it('High contrast has no pattern to pick, and says why', () => {
    show({ theme: 'contrast' });
    expect(screen.getByText(/High contrast keeps the page plain/)).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Pattern' })).toBeNull();
  });

  it('strength and card style, and what Glass can’t do', () => {
    const { setLook, rerender, setTheme } = show();
    fireEvent.click(screen.getByRole('radio', { name: 'Soft' }));
    expect(setLook).toHaveBeenCalledWith({ strength: 'soft' });
    fireEvent.click(screen.getByRole('radio', { name: 'Outlined' }));
    expect(setLook).toHaveBeenLastCalledWith({ card: 'outlined' });
    const glass = (theme, strength) => rerender(<ThemingArchitecture theme={theme} setTheme={setTheme} look={{ ...DEFAULT_LOOK, card: 'glass', strength }} setLook={setLook} />);
    glass('ocean', 'clear');
    expect(screen.queryByText(/nearly solid|Yours is off/)).toBeNull();
    glass('sakura', 'clear');
    expect(screen.getByText(/nearly solid/)).toBeInTheDocument();
    glass('ocean', 'off');
    expect(screen.getByText(/Yours is off/)).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Pattern' })).toBeNull();
  });

  it('the preview of the default theme uses that theme’s real colours', () => {
    const root = fs.readFileSync('src/styles/index.css', 'utf8').match(/:root \{([^}]*)\}/)[1];
    const { container } = show({ theme: 'light' });
    const { style } = container.querySelector('[data-theme="dark"]');
    for (const v of ['--bg-primary', '--bg-surface', '--bg-surface2', '--text-main', '--text-muted', '--border-light']) expect(root, v).toContain(`${v}: ${style.getPropertyValue(v)};`);
  });
});
