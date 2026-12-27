import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { SCREENS, signIn, visit } from './helpers';

// No words run out of their box or over other words, on any screen a learner opens: at 360 px,
// and at 400 px with text a third larger, as some set their phones. A component test can't see
// this, since it has no layout: "Superconductor" ran into itself three times on the profile card
// until a learner sent a picture of it (2026-12-28).

const require = createRequire(import.meta.url);
const prisma = require(path.resolve(process.cwd(), '../ree-tracker-backend/src/config/db'));
test.afterAll(() => prisma.$disconnect());

/** What spills on the page (in its dialog, when one is open), in words. */
const spills = (page: Page) => page.evaluate(() => {
  const found = new Set<string>();
  const parts: { r: DOMRect; text: string; el: Element }[] = [];
  const inBox = new Map<Element, DOMRect[]>();
  const root = document.querySelector('[role=dialog]') || document.querySelector('main') || document.body;
  const up = (el: Element, test: (n: Element, s: CSSStyleDeclaration) => boolean) => {
    for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) if (test(n, getComputedStyle(n))) return true;
    return false;
  };
  const unseen = (el: Element) => up(el, (_n, s) => s.visibility === 'hidden' || s.opacity === '0' || (s.position === 'absolute' && s.width === '1px'));
  const cutOff = (el: Element, r: DOMRect) => up(el, (n, s) => {
    const q = n.getBoundingClientRect();
    return (s.overflowX !== 'visible' && (r.right > q.right + 1 || r.left < q.left - 1)) || (s.overflowY !== 'visible' && (r.bottom > q.bottom + 1 || r.top < q.top - 1));
  });
  const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const node = words.currentNode as Text;
    const el = node.parentElement!;
    const text = node.data.trim().slice(0, 30);
    const folded = el.closest('details:not([open])'); // measured by the browser, though not drawn
    if (!text || el.closest('.katex, svg, select, table') || (folded && !el.closest('summary')) || unseen(el)) continue;
    let box: Element = el;
    while (getComputedStyle(box).display === 'inline') box = box.parentElement!;
    const b = box.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 2 || cutOff(el, r)) continue;
      if (r.right > b.right + 2 || r.left < b.left - 2) found.add(`"${text}" is wider than its box`);
      parts.push({ r, text, el });
      inBox.set(box, [...(inBox.get(box) ?? []), r]);
    }
  }
  // Words that wrapped past the end of their box, as in a pill of a fixed height. By box, since
  // "Ability 50%" is three pieces; one large figure on a tight line is taller than it and fine.
  inBox.forEach((rs, box) => {
    const lines = new Set(rs.map((r) => Math.round(r.top / 4))).size;
    const height = Math.max(...rs.map((r) => r.bottom)) - Math.min(...rs.map((r) => r.top));
    if (lines > 1 && height > box.getBoundingClientRect().height * 1.15 + 2) found.add(`"${box.textContent!.trim().slice(0, 30)}" is taller than its box`);
  });
  parts.forEach((a, i) => parts.slice(i + 1, i + 40).forEach((d) => {
    if (a.el.contains(d.el) || d.el.contains(a.el)) return;
    const across = Math.min(a.r.right, d.r.right) - Math.max(a.r.left, d.r.left);
    const down = Math.min(a.r.bottom, d.r.bottom) - Math.max(a.r.top, d.r.top);
    if (across > 3 && down > 6) found.add(`"${a.text}" runs over "${d.text}"`);
  }));
  return [...found];
});

test('no words spill on any screen, at 360px and at 400px with larger text', async ({ page, context }) => {
  test.setTimeout(180_000);
  await signIn(page);
  const left = SCREENS.filter((s) => !s.startsWith('/admin'));
  const wrong: Record<string, string[]> = {};
  // Three tabs at a time, and each screen opened once for both sizes: one by one took minutes.
  await Promise.all([1, 2, 3].map(async () => {
    const tab = await context.newPage();
    for (let screen = left.shift(); screen; screen = left.shift()) {
      await tab.setViewportSize({ width: 360, height: 800 });
      await visit(tab, screen);
      await expect(tab.getByRole('heading', { level: 1 }).first()).toBeAttached({ timeout: 20_000 });
      await tab.waitForLoadState('networkidle');
      const now = await spills(tab);
      await tab.setViewportSize({ width: 400, height: 800 });
      await tab.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
      const larger = (await spills(tab)).map((x) => `with larger text, ${x}`);
      if (now.length + larger.length) wrong[screen] = [...now, ...larger];
    }
    await tab.close();
  }));
  expect(wrong).toEqual({});
});

test('five badges at the longest level fit on a profile and on the card others open', async ({ page }) => {
  const { id } = await prisma.user.findFirst({ where: { email: 'learner@e2e.test' }, select: { id: true } });
  const shown = ['topics-mastered', 'answers', 'balanced-weeks', 'assigned-sets', 'battles-won'];
  await prisma.userBadge.createMany({ data: shown.map((badge) => ({ userId: id, badge, level: 4 })), skipDuplicates: true });
  await prisma.user.update({ where: { id }, data: { shownBadges: shown } });
  try {
    await signIn(page);
    // 412 is where it was seen: at 360 the names were hidden for want of room.
    for (const width of [360, 412]) {
      await page.setViewportSize({ width, height: 640 });
      await visit(page, '/profile');
      const badges = page.getByRole('list', { name: 'Badges on display' });
      await expect(badges.getByText('Superconductor')).toHaveCount(5, { timeout: 20_000 });
      expect(await spills(page), `/profile at ${width}px`).toEqual([]);

      await visit(page, '/account#profile');
      await page.getByRole('button', { name: 'See what others see' }).click();
      const card = page.getByRole('dialog');
      await expect(card.getByText('Superconductor')).toHaveCount(5, { timeout: 20_000 });
      expect(await spills(page), `the card at ${width}px`).toEqual([]);
      // Customize stays in reach, however long the card is.
      await expect(card.getByRole('link', { name: 'Customize your profile' })).toBeInViewport({ ratio: 1 });
    }
  } finally {
    await prisma.user.update({ where: { id }, data: { shownBadges: [] } });
    await prisma.userBadge.deleteMany({ where: { userId: id, badge: { in: shown }, level: 4 } });
  }
});
