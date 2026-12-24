// End-to-end smoke test against the built app (run `npm run build` first, or `npm run test:e2e`).
// One session, in order: launch, edit, preview, export, then check that the whole session made
// no network requests.
import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

// Linux CI runners cannot use Chromium's setuid sandbox; the app still sets sandbox: true.
const launchArgs = process.platform === 'linux' ? ['--no-sandbox'] : [];

test.describe.configure({ mode: 'serial' });

let app;
let page;
let downloads;

test.beforeAll(async () => {
    downloads = mkdtempSync(join(tmpdir(), 'diagrammable-e2e-'));
    app = await electron.launch({ args: [...launchArgs, '.'] });
    // Save downloads silently instead of opening a dialog.
    await app.evaluate(({ session }, dir) => {
        session.defaultSession.on('will-download', (_event, item) => {
            item.setSavePath(`${dir}/${item.getFilename()}`);
        });
    }, downloads);
    page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
});

test.afterAll(async () => {
    await app?.close();
});

test('the renderer is isolated and only sees the narrow preload API', async () => {
    const exposed = await page.evaluate(() => ({
        api: Object.keys(window.api).sort(),
        hasRequire: typeof window.require,
        hasProcess: typeof window.process,
        hasElectron: typeof window.electron,
        hasIpc: typeof window.ipcRenderer,
    }));
    expect(exposed).toEqual({
        api: ['getBlockedRequestCount', 'openExternal'],
        hasRequire: 'undefined',
        hasProcess: 'undefined',
        hasElectron: 'undefined',
        hasIpc: 'undefined',
    });
});

test('the production page carries a strict content security policy', async () => {
    const csp = await page
        .locator('meta[http-equiv="Content-Security-Policy"]')
        .getAttribute('content');
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("connect-src 'none'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
});

test('every sample diagram renders', async () => {
    const tabs = page.getByRole('tab');
    const count = await tabs.count();
    expect(count).toBeGreaterThanOrEqual(8);
    for (let i = 0; i < count; i++) {
        await tabs.nth(i).click();
        const name = (await tabs.nth(i).textContent()).trim();
        const svg = page.locator('#svgContainer svg');
        await expect(svg, name).toBeVisible();
        await expect(svg.locator('text, .nodeLabel, .label').first(), name).toBeAttached();
        await expect(page.locator('#svgContainer'), name).not.toContainText('Syntax error');
    }
});

test('launch, edit, preview and export a diagram', async () => {
    await page.getByRole('tab', { name: 'Flowchart' }).click();
    await page.getByRole('button', { name: 'Use Selected' }).click();
    await expect(page.locator('#preview-container svg')).toBeVisible();

    // edit: replace the text in the CodeMirror editor
    await page.evaluate(() => {
        document.querySelector('.CodeMirror').CodeMirror.setValue('graph LR\nStart --> Finish');
    });
    await expect(page.locator('#preview-container')).toContainText('Finish');
    await expect(page.locator('#preview-container')).not.toContainText('Laptop');

    // invalid text keeps the last good render on screen
    await page.evaluate(() => {
        document.querySelector('.CodeMirror').CodeMirror.setValue('graph LR\nStart -->');
    });
    await page.waitForTimeout(500);
    await expect(page.locator('#preview-container')).toContainText('Finish');

    await page.evaluate(() => {
        document.querySelector('.CodeMirror').CodeMirror.setValue('graph LR\nStart --> Finish');
    });

    // export
    await page.locator('#export-png-button').click();
    await expect
        .poll(() => readdirSync(downloads).filter((f) => f.endsWith('.png')).length)
        .toBe(1);
    const png = readFileSync(
        join(
            downloads,
            readdirSync(downloads).find((f) => f.endsWith('.png'))
        )
    );
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.length).toBeGreaterThan(500);
});

test('the diagram and its type survive a reload', async () => {
    await page.reload();
    await expect(page.locator('#preview-container')).toContainText('Finish');
});

test('the Guide page is local content', async () => {
    await page.evaluate(() => (window.location.hash = '#/guide'));
    await expect(page.getByRole('heading', { name: 'User Guide' })).toBeVisible();
    await expect(page.locator('iframe')).toHaveCount(0);
});

test('the renderer cannot reach the network', async () => {
    const outcome = await page.evaluate(async () => {
        try {
            await fetch('https://example.com/');
            return 'reached';
        } catch {
            return 'blocked';
        }
    });
    expect(outcome).toBe('blocked');
});

// Keep this test last: it covers everything the session above did.
test('the whole session made no blocked, and so no attempted, network requests', async () => {
    // The fetch above is stopped by the CSP before it becomes a request, so it is not counted.
    expect(await page.evaluate(() => window.api.getBlockedRequestCount())).toBe(0);
});
