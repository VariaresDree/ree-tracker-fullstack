import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { signIn } from './helpers';

// An assigned exam from Today's link to its results, on a phone: the Start
// sheet, the timed sitting, the score by topic, the tagged try on the set's row,
// and the Leaderboard after it. Named to run last: it records answers. Its
// rows are its own, so no other spec's counts change.

const require = createRequire(import.meta.url);
const prisma = require(path.resolve(process.cwd(), '../ree-tracker-backend/src/config/db'));
const EXAM = 'e2e-assigned-exam';
const TITLE = 'EE Weekly Exam 9 (EE) CG2024A';
const ids = [1, 2, 3, 4].map((n) => `e2e-ax${n}`);

const clear = async () => {
  await prisma.assignedExam.deleteMany({ where: { id: EXAM } });
  await prisma.question.deleteMany({ where: { id: { in: ids } } });
};

test.beforeAll(async () => {
  await clear();
  await prisma.question.createMany({
    data: ids.map((id, i) => ({
      id, subject: 'EE', subtopic: i < 2 ? 'Electric Circuits 1' : 'Electrical Machinery 1', text: `Assigned item ${i + 1}: pick A`,
      options: ['A', 'B', 'C', 'D'], answer: 'A', fixedExplanation: '**Key idea:** A.\n\n**Why:** It is A.\n\n**Answer:** A', type: 'conceptual',
    })),
  });
  await prisma.assignedExam.create({
    data: { id: EXAM, title: TITLE, subject: 'EE', questionIds: ids, timeLimitSecs: 3600, status: 'published', kind: 'exam', sectionId: 'weekly-exam', publishedAt: new Date() },
  });
});

test.afterAll(async () => {
  await clear();
  await prisma.$disconnect();
});

test('an assigned exam: open it, sit it, see the score by topic and the try on its row', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(`/exams?tab=assigned&start=${EXAM}`);

  const sheet = page.getByRole('dialog', { name: 'EE Weekly Exam 9' });
  await expect(sheet).toContainText('4 items', { timeout: 20_000 });
  await sheet.getByRole('button', { name: 'Start timed' }).click();

  // The reviewer's order, and one answer right. The choices are shuffled, so it goes by the text.
  await expect(page.getByText('Assigned item 1: pick A')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('radiogroup', { name: 'Answer choices' }).getByRole('radio', { name: /\bA$/ }).first().click();
  await page.getByRole('button', { name: 'Submit exam' }).click();
  await page.getByRole('dialog', { name: 'Submit this exam?' }).getByRole('button', { name: 'Submit exam' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'EE Weekly Exam 9' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'By topic' })).toBeVisible();
  await expect(page.getByText('Electrical Machinery 1', { exact: true }).first()).toBeVisible();

  // The server tagged the sitting as a try at this exam.
  await page.goto('/exams?tab=assigned&subject=EE');
  await expect(page.getByText(/1 try/).first()).toBeVisible({ timeout: 20_000 });

  await page.goto('/leaderboard');
  await expect(page.getByRole('heading', { level: 1, name: 'Leaderboard' })).toBeVisible();
  await expect(page.getByText('You', { exact: true }).first()).toBeVisible({ timeout: 20_000 });
});

test('an assigned exam on paper: printed whole, and another set of it for the next seat', async ({ page }) => {
  await signIn(page);
  await page.goto(`/exams?tab=assigned&start=${EXAM}&how=print`);
  const sheet = page.getByRole('dialog', { name: 'EE Weekly Exam 9' });
  await expect(sheet.getByRole('radio', { name: 'Print' })).toBeChecked({ timeout: 20_000 });
  await sheet.getByRole('button', { name: 'Print this exam' }).click();

  await expect(page).toHaveURL(/\/print\/[0-9A-HJKMNP-TV-Z]{12}$/, { timeout: 30_000 });
  const first = page.url();
  await expect(page.getByRole('heading', { level: 1, name: /SET A · EE Weekly Exam 9 · CG2024A/ })).toBeVisible();
  // The reviewer's four questions in order, the answer sheet and the key.
  const pages = page.locator('.ree-sheets');
  await expect(pages.locator('.ree-item')).toHaveCount(4, { timeout: 30_000 });
  await expect(pages.locator('.ree-item').first()).toContainText('Assigned item 1: pick A');
  await expect(pages.locator('svg[data-sheet-page="1"]')).toBeVisible();
  await expect(pages.locator('.ree-key-row')).toHaveCount(4);

  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Make another set' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /SET B · EE Weekly Exam 9/ })).toBeVisible({ timeout: 30_000 });
  expect(page.url()).not.toBe(first);
  await expect(pages.locator('.ree-item').first()).toContainText('Assigned item 1: pick A');
});
