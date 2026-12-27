// src/features/profile/ThemingArchitecture.jsx
//
// Settings › Look: the theme, what is behind the page, and the card style. Each choice is a
// small picture of itself, in the theme's own colours, and applies at once.
import { cn, SegmentedControl } from '../../components/ui';
import { BACKGROUNDS } from '../../theme/backgrounds';
import { THEMES } from '../../theme/themeList';
import { knownTheme } from '../../theme/themes';

const GROUPS = [['dark', 'Dark'], ['light', 'Light'], ['colour', 'Colourful']];
const STRENGTHS = [{ value: 'off', label: 'Off' }, { value: 'soft', label: 'Soft' }, { value: 'clear', label: 'Clear' }];
const CARDS = [{ value: 'standard', label: 'Standard' }, { value: 'flat', label: 'Flat' }, { value: 'outlined', label: 'Outlined' }, { value: 'glass', label: 'Glass' }];
// Their text has no contrast to spare, so their cards stay all but solid (--glass-low, index.css).
const SOLID = new Set(['cyberpunk', 'sakura', 'math', 'contrast']);

// The default theme's colours sit on :root, so inside another theme they have to be said again.
const DARK = { '--bg-primary': '#0b0f1a', '--bg-surface': '#121826', '--bg-surface2': '#1a2236', '--text-main': '#f1f5f9', '--text-muted': '#818fa4', '--border-light': 'rgba(255, 255, 255, 0.12)' };
const LINE = 'block h-1 rounded-full bg-[var(--text-muted)]';

/** A screen in miniature: the sidebar, a heading, two cards and a button. */
function Screen({ theme }) {
  return (
    <span aria-hidden="true" data-theme={theme.id} style={{ '--accent': theme.accent ?? '#7c5cff', ...(theme.id === 'dark' ? DARK : {}) }} className="flex w-full aspect-[8/5] overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-light)] bg-[var(--bg-primary)]">
      <span className="w-1/5 flex flex-col gap-1 p-1 bg-[var(--bg-surface)]"><span className="block h-1.5 rounded-full bg-[var(--accent)]" /><span className={LINE} /><span className={LINE} /></span>
      <span className="flex-1 flex flex-col gap-1.5 p-1.5">
        <span className="block h-1.5 w-2/3 rounded-full bg-[var(--text-main)]" />
        <span className="flex-1 flex flex-col justify-center gap-1 px-1.5 rounded-[3px] border border-[var(--border-light)] bg-[var(--bg-surface)]"><span className={cn(LINE, 'w-4/5')} /><span className={cn(LINE, 'w-1/2')} /></span>
        <span className="flex gap-1.5 items-center"><span className="block flex-1 h-3 rounded-[3px] bg-[var(--bg-surface2)]" /><span className="block w-1/3 h-3 rounded-[3px] bg-[var(--accent)]" /></span>
      </span>
    </span>
  );
}

/** Arrow keys move between a group's radios and pick, as native ones do; Tab enters and leaves the group once. */
function onArrows(e) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const all = [...e.currentTarget.querySelectorAll('[role="radio"]')];
  const next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
  next.focus();
  next.click();
}

/** A radio that is a picture with its name under it. */
function Choice({ selected, onPick, label, title, children }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={selected ? 0 : -1}
      title={title}
      onClick={onPick}
      className={cn('p-1.5 min-w-0 rounded-[var(--radius-default)] border flex flex-col gap-1.5 cursor-pointer transition-colors', selected ? 'bg-surface3 border-[color-mix(in_srgb,var(--accent)_45%,transparent)] ring-1 ring-[var(--accent)]' : 'border-border2 hover:bg-surface2')}
    >
      {children}
      <span className={cn('text-xs font-medium', selected ? 'text-textMain' : 'text-muted2')}>{label}</span>
    </button>
  );
}

const TILES = 'grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] @md:grid-cols-4 gap-2';
const Head = ({ title, children }) => <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h3 className="text-h3 text-textMain">{title}</h3></div>{children}</div>;

export default function ThemingArchitecture({ theme: picked, setTheme, look, setLook }) {
  const theme = knownTheme(picked);
  const own = !BACKGROUNDS.some((b) => b.id === look.background);
  // The pattern itself at half size, in this theme's ink but strong enough to see.
  const pattern = (vars) => ({ backgroundColor: 'var(--text-main)', opacity: 0.45, maskImage: vars['--bg-mask'], maskSize: vars['--bg-size'], maskPosition: vars['--bg-position'], maskRepeat: vars['--bg-repeat'] });
  return (
    <div className="@container flex flex-col gap-6">
      <div role="radiogroup" aria-label="Theme" onKeyDown={onArrows} className="flex flex-col gap-4">
        <h3 className="text-h3 text-textMain">Theme</h3>
        {GROUPS.map(([id, name]) => (
          <div key={id} role="group" aria-labelledby={`themes-${id}`} className="flex flex-col gap-2">
            <p id={`themes-${id}`} className="text-sm font-medium text-muted2">{name}</p>
            <div className={TILES}>
              {THEMES.filter((t) => t.group === id).map((t) => <Choice key={t.id} selected={theme === t.id} title={t.desc} label={t.label} onPick={() => setTheme(t.id)}><Screen theme={t} /></Choice>)}
            </div>
          </div>
        ))}
      </div>

      <section aria-label="Background" className="flex flex-col gap-3 pt-5 border-t border-border">
        <Head title="Background"><SegmentedControl label="Background strength" size="sm" options={STRENGTHS} value={look.strength} onChange={(strength) => setLook({ strength })} /></Head>
        {look.strength === 'off' || theme === 'contrast' ? <p className="text-sm text-muted2">{theme === 'contrast' ? 'High contrast keeps the page plain, so nothing sits behind the words.' : 'The page is one plain colour. Pick Soft or Clear to choose a pattern.'}</p> : (
          <div role="radiogroup" aria-label="Pattern" onKeyDown={onArrows} className={TILES}>
            <Choice selected={own} label="The theme’s own" onPick={() => setLook({ background: null, vars: null })}><span aria-hidden="true" className="grid place-items-center w-full h-14 rounded-[var(--radius-sm)] bg-bg text-xs text-muted2">Auto</span></Choice>
            {BACKGROUNDS.map((b) => (
              <Choice key={b.id} selected={look.background === b.id} label={b.label} onPick={() => setLook({ background: b.id, vars: b.vars })}>
                <span aria-hidden="true" className="block w-full h-14 rounded-[var(--radius-sm)] bg-bg overflow-hidden"><span className="block w-[200%] h-[200%] scale-50 origin-top-left" style={pattern(b.vars)} /></span>
              </Choice>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Cards" className="flex flex-col gap-3 pt-5 border-t border-border">
        <Head title="Cards"><SegmentedControl label="Card style" size="sm" options={CARDS} value={look.card} onChange={(card) => setLook({ card })} /></Head>
        {look.card === 'glass' && (SOLID.has(theme) || look.strength === 'off') && (
          <p className="text-sm text-muted2">{look.strength === 'off' ? 'Glass shows the background through your cards, so it needs one. Yours is off.' : 'This theme keeps its cards nearly solid, so the words on them stay easy to read.'}</p>
        )}
      </section>
    </div>
  );
}
