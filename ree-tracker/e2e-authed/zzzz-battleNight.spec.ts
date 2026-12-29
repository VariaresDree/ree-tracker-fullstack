import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { signIn, todayReady } from './helpers';

// A battle night with three real players and one late one: Today's card opens
// the lobby, the battle starts by itself, everyone answers, and the results show
// places, who came late and wasn't rated, and the next date. Its rows and
// two of its players are its own. Named to run last: it records answers.

const require = createRequire(import.meta.url);
const prisma = require(path.resolve(process.cwd(), '../ree-tracker-backend/src/config/db'));
const NIGHT = 'E2ENIT';
const TOPIC = 'E2E battle night';
const ids = [1, 2, 3, 4, 5].map((n) => `e2e-bn${n}`);
const EXTRA = ['carlo', 'dana'].map((n) => ({ name: n, email: `${n}@e2e.test`, password: 'e2e-password-3' }));
const LEAD_MS = 45_000;

const clear = async () => {
  await prisma.battle.deleteMany({ where: { nightId: NIGHT } });
  await prisma.battleNight.deleteMany({ where: { id: NIGHT } });
  await prisma.question.deleteMany({ where: { id: { in: ids } } });
  await prisma.user.deleteMany({ where: { email: { in: EXTRA.map((e) => e.email) } } });
};

test.beforeAll(async () => {
  await clear();
  for (const e of EXTRA) {
    await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: e.email, password: e.password, returnSecureToken: true }),
    });
  }
  await prisma.question.createMany({
    data: ids.map((id, i) => ({ id, subject: 'EE', subtopic: TOPIC, text: `Night item ${i + 1}: pick A`, options: ['A', 'B', 'C', 'D'], answer: 'A', type: 'conceptual' })),
  });
});
test.afterAll(async () => { await clear(); await prisma.$disconnect(); });

test('a battle night, from Today to the next date', async ({ browser }) => {
  test.setTimeout(180_000);
  const open = async (who: { email: string; password: string } | 'learner' | 'admin') => {
    const page = await (await browser.newContext({ viewport: { width: 375, height: 800 } })).newPage();
    if (typeof who === 'string') await signIn(page, who);
    else {
      await page.goto('/');
      await page.getByLabel(/Email address/i).fill(who.email);
      await page.getByLabel('Password', { exact: true }).fill(who.password);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await todayReady(page);
    }
    return page;
  };
  const [learner, admin, carlo] = [await open('learner'), await open('admin'), await open(EXTRA[0])];
  const dana = await open(EXTRA[1]);
  const host = await prisma.user.findFirst({ where: { email: 'admin@e2e.test' }, select: { id: true } });
  const startsAt = new Date(Date.now() + LEAD_MS);
  await prisma.battleNight.create({
    data: { id: NIGHT, createdById: host.id, config: { mode: 'subject', subject: 'EE', subtopic: TOPIC, count: 5, isPrcStandard: false }, timeLimitSecs: 600, startsAt, weekly: true },
  });

  // From Today, from Exams › Battles, and from the group chat's link.
  await learner.reload();
  await admin.goto('/exams?tab=battles');
  await carlo.goto(`/battle-night/${NIGHT}`);
  for (const page of [learner, admin, carlo]) {
    await page.getByRole('button', { name: 'Join the lobby' }).click({ timeout: 20_000 });
    await expect(page.getByRole('timer')).toContainText('Starts in');
    await expect(page.getByRole('button', { name: /Start battle/ })).toHaveCount(0);
  }

  // It starts by itself, and everyone lands in the exam.
  const inExam = (page: Page) => expect(page.getByText(/Night item \d: pick A/).first()).toBeVisible({ timeout: 60_000 });
  for (const page of [learner, admin, carlo]) await inExam(page);

  // Dana comes late, through the link.
  await dana.goto(`/battle-night/${NIGHT}`);
  await expect(dana.getByText(/your rating stays the same/)).toBeVisible({ timeout: 20_000 });
  await dana.getByRole('button', { name: 'Join now' }).click();
  await dana.getByRole('button', { name: /Enter exam room/ }).click();
  await inExam(dana);

  // One answer each, then submit. Dana, last in, gets hers right. The learner, first out, sees
  // who is still answering and practises meanwhile, on questions that aren't the battle's.
  for (const page of [learner, admin, carlo, dana]) {
    await page.getByRole('radiogroup', { name: 'Answer choices' }).getByRole('radio', { name: page === dana ? /\bA$/ : /\bB$/ }).first().click();
    await page.getByRole('button', { name: 'Submit exam' }).click();
    await page.getByRole('dialog', { name: 'Submit this exam?' }).getByRole('button', { name: 'Submit exam' }).click();
    if (page !== learner) continue;
    await expect(page.getByText('0 / 5')).toBeVisible();
    await expect(page.getByText('1 of 4 finished')).toBeVisible();
    await page.getByRole('button', { name: /while you wait$/ }).click({ timeout: 20_000 });
    await expect(page.getByRole('radiogroup', { name: 'Answer choices' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Night item/)).toHaveCount(0);
  }

  // The results: the next date for who stayed, and word of them in the middle of Practice.
  await expect(carlo.getByText(/Next battle night:/)).toBeVisible({ timeout: 30_000 });
  await expect(carlo.getByText(/^You came \d\w\w of 4\.$/)).toBeVisible();
  await expect(learner.getByText(/^Battle results are in: you came \d\w\w of 4\.$/)).toBeVisible();
  await learner.getByRole('button', { name: 'See places' }).click();
  await expect(learner.getByText(/^Battle results are in/)).toHaveCount(0);
  await expect(learner.getByRole('heading', { name: 'Final scores' })).toBeVisible({ timeout: 20_000 });
  await expect(learner.getByText('Joined late')).toHaveCount(1);
  await expect(learner.getByText('not rated')).toHaveCount(1);
  await learner.getByRole('button', { name: 'I’m in' }).click();
  await expect(learner.getByRole('button', { name: 'I’m in' })).toHaveAttribute('aria-pressed', 'true');

  const battle = await prisma.battle.findFirst({ where: { nightId: NIGHT }, include: { outcomes: { orderBy: { placement: 'asc' }, include: { user: { select: { email: true } } } } } });
  expect(battle.status).toBe('COMPLETED');
  expect(battle.startedAt.getTime() - startsAt.getTime()).toBeLessThan(3000);
  expect(battle.outcomes).toHaveLength(4);
  expect(battle.outcomes[0]).toMatchObject({ score: 1, eloDelta: 0, user: { email: 'dana@e2e.test' } });
});
