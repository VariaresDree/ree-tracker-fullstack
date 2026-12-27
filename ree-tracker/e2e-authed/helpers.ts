import { expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { EMAIL, PASSWORD, ADMIN_EMAIL, ADMIN_PASSWORD } = require('./seed.cjs');

const ACCOUNTS = {
  learner: { email: EMAIL, password: PASSWORD },
  admin: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
};

const tabs = (path: string, ids: string[]) => ids.map((id) => `${path}?tab=${id}`);

/** Every screen and tab, for an admin. */
export const SCREENS = [
  '/',
  '/daily-five',
  '/practice',
  ...tabs('/exams', ['mock', 'assigned', 'gauntlet', 'battles', 'rankings', 'history', 'paper']),
  ...tabs('/leaderboard', ['today', 'week', 'overall']),
  ...tabs('/progress', ['overview', 'topics', 'topics&view=syllabus', 'weak-spots', 'weak-spots&view=confidence', 'habits', 'plan', 'achievements']),
  '/library',
  '/library?q=power',
  ...tabs('/library', ['handouts', 'files', 'quizzes', 'lessons', 'formulas', 'conversion', 'notebook', 'bookmarks']),
  '/account',
  '/profile',
  ...['profile', 'appearance', 'notifications', 'offline', 'data', 'security'].map((section) => `/account#${section}`),
  '/admin',
  ...tabs('/admin', ['questions', 'exams', 'learners', 'explanations', 'references', 'syllabus', 'handouts', 'ai', 'health']),
  '/admin?tab=learners&view=profiles',
  '/admin?tab=learners&view=badges',
  '/admin?tab=exams&exam=new',
  ...['add', 'add&how=import', 'add&how=file', 'add&how=manual', 'review', 'fix', 'tag', 'reports'].map((view) => `/admin?tab=questions&view=${view}`),
  '/simulator',
  '/diagnostic',
  '/focus',
  '/scan',
];

/**
 * Load a screen afresh. From /account#data to /account#security only the address changes:
 * nothing loads, so waiting for the network returns at once, on a page still filling in.
 */
export async function visit(page: Page, screen: string) {
  if (screen.includes('#')) await page.goto('about:blank');
  await page.goto(screen);
}

/** Sign in through the real login form at an address, against the Auth emulator, and land there. */
export async function signInAt(page: Page, path: string, who: keyof typeof ACCOUNTS = 'learner') {
  const { email, password } = ACCOUNTS[who];
  await page.goto(path);
  await page.getByLabel(/Email address/i).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/**
 * Today has settled: its hero shows once every source that can lead has answered (until
 * then it is a skeleton with no text). An account with no answers gets "Start here".
 */
export const todayReady = (page: Page) => expect(page.getByText(/^(Up next|Start here)$/)).toBeVisible({ timeout: 20_000 });

/** Sign in and wait for Today (the learner unless told otherwise). */
export async function signIn(page: Page, who: keyof typeof ACCOUNTS = 'learner') {
  await signInAt(page, '/', who);
  await todayReady(page);
}
