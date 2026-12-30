import { test, expect } from '@playwright/test';

// The app has to open while its service worker can't answer. Android suspends a
// background Chrome tab's process, and the worker with it: the installed app then
// stayed on its logo until Chrome was closed (public/shell-routes-sw.js). The debugger
// holds the worker still here, against the built app, since the dev server has none.
test.use({ baseURL: 'http://localhost:4173' });

for (const path of ['/', '/login']) {
  test(`${path} opens while the service worker is held still`, async ({ page, context, browser }) => {
    await page.goto('/');
    // Activated, not just in control: a browser always waits for a worker that is taking over.
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, { timeout: 45_000 });

    const cdp = await browser.newBrowserCDPSession();
    const { targetInfos } = await cdp.send('Target.getTargets');
    const worker = targetInfos.find((t) => t.type === 'service_worker' && t.url.startsWith('http://localhost:4173/'));
    // An idle worker is stopped, and a stopped one can't be held: wake it first.
    await page.evaluate(() => fetch('/version.json'));
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: worker!.targetId, flatten: false });
    const send = (id: number, method: string, params = {}) => cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) });
    const held = new Promise<void>((done) => cdp.on('Target.receivedMessageFromTarget', (m) => { if (m.message.includes('Debugger.paused')) done(); }));
    await send(1, 'Debugger.enable');
    await send(2, 'Debugger.pause');
    await send(3, 'Runtime.evaluate', { expression: '1' });
    await held;

    const opened = await context.newPage();
    await opened.goto(path, { waitUntil: 'commit', timeout: 10_000 });
    await expect(opened.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  });
}
