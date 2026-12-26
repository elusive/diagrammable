// End-to-end smoke test against the built app (run `npm run build` first, or `npm run test:e2e`).
// One session, in order: launch, edit, preview, export, then check that the whole session made
// no network requests.
import { _electron as electron, expect, test } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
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
    // A throwaway profile, so the test never touches the developer's recent files or draft.
    const profile = mkdtempSync(join(tmpdir(), 'diagrammable-e2e-profile-'));
    app = await electron.launch({ args: [...launchArgs, `--user-data-dir=${profile}`, '.'] });
    page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
});

test.afterAll(async () => {
    // If a test failed midway the document may be unsaved; answer "Don't Save" so quitting
    // is not held up by the confirmation dialog.
    await app?.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1 });
    });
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
        api: ['clipboard', 'document', 'exportImage', 'getBlockedRequestCount', 'openExternal'],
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
    const tabs = page.getByRole('tablist', { name: 'Diagram Type Selection' }).getByRole('tab');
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
    await page
        .getByRole('tablist', { name: 'Diagram Type Selection' })
        .getByRole('tab', { name: 'Flowchart' })
        .click();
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
    await expect(page.getByRole('alert')).toContainText('Syntax error at line 2, column 10');
    await expect(page.getByRole('alert')).toContainText('Showing the last diagram that worked');
    await expect(page.locator('.CodeMirror .cm-error-line')).toHaveCount(1);
    await expect(page.locator('#preview-container')).toContainText('Finish');

    await page.evaluate(() => {
        document.querySelector('.CodeMirror').CodeMirror.setValue('graph LR\nStart --> Finish');
    });
    await expect(page.getByRole('alert')).toHaveCount(0);

    // export: the native save dialog is answered from the main process
    const answerSaveWith = (path) =>
        app.evaluate(({ dialog }, p) => {
            dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
        }, path);

    await answerSaveWith(join(downloads, 'diagram'));
    await page.getByLabel('Image scale').selectOption('2');
    await page.getByLabel('Image background').selectOption('white');
    await page.locator('#export-png-button').click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved diagram.png' })).toBeVisible();
    const png = readFileSync(join(downloads, 'diagram.png'));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.length).toBeGreaterThan(500);
    // the definition travels inside the image
    expect(png.toString('latin1')).toContain('Diagrammable-Definition');
    expect(png.toString('utf8')).toContain('graph LR\nStart --> Finish');

    await answerSaveWith(join(downloads, 'diagram-vector'));
    await page.locator('#export-svg-button').click();
    await expect(
        page.getByRole('status').filter({ hasText: 'Saved diagram-vector.svg' })
    ).toBeVisible();
    const svg = readFileSync(join(downloads, 'diagram-vector.svg'), 'utf8');
    expect(svg).toContain('<svg');
    expect(svg).toContain('Finish');
    expect(svg).toContain('<desc>graph LR\nStart --&gt; Finish</desc>');

    // while the text does not draw, the picture is the last good one, and so is the definition in it
    await page.evaluate(() => {
        document
            .querySelector('.CodeMirror')
            .CodeMirror.setValue('graph LR\nStart --> Finish\nFinish -->');
    });
    await expect(page.getByRole('alert')).toContainText('Syntax error');
    await answerSaveWith(join(downloads, 'stale'));
    await page.locator('#export-svg-button').click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved stale.svg' })).toBeVisible();
    expect(readFileSync(join(downloads, 'stale.svg'), 'utf8')).toContain(
        '<desc>graph LR\nStart --&gt; Finish</desc>'
    );
    await page.evaluate(() => {
        document.querySelector('.CodeMirror').CodeMirror.setValue('graph LR\nStart --> Finish');
    });
    await expect(page.getByRole('alert')).toHaveCount(0);

    // clipboard: a real image, and the source text
    await page.locator('#copy-image-button').click();
    await expect(page.getByRole('status').filter({ hasText: 'Image copied' })).toBeVisible();
    const copiedWidth = await app.evaluate(async ({ clipboard }) => {
        const [item] = await clipboard.read();
        const png = new DataView(await (await item.getType('image/png')).arrayBuffer());
        return png.getUint32(16); // width field of the IHDR chunk
    });
    expect(copiedWidth).toBeGreaterThan(10);
    await page.locator('#copy-source-button').click();
    await expect(page.getByRole('status').filter({ hasText: 'Source copied' })).toBeVisible();
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(
        'graph LR\nStart --> Finish'
    );
});

test('the diagram and its type survive a reload', async () => {
    await page.reload();
    await expect(page.locator('#preview-container')).toContainText('Finish');
});

test('open, edit and save files through the main process', async () => {
    const opened = join(downloads, 'opened.mmd');
    writeFileSync(opened, 'sequenceDiagram\r\nAlice->>Bob: Hello\r\n');

    // The native dialogs cannot be driven from a test, so answer them from the main process.
    await app.evaluate(({ dialog }, path) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
        dialog.showMessageBox = async () => ({ response: 1 });
    }, opened);
    const title = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].title);

    // The current diagram is unsaved; opening a file asks first ("Don't Save"), then loads it.
    await page.evaluate(() => window.api.document.open());
    await expect(page.locator('#preview-container')).toContainText('Alice');
    await expect.poll(title).toBe('opened.mmd \u2014 Diagrammable');

    // Editing marks the document unsaved; saving writes it back to the same file.
    await page.evaluate(() => {
        document
            .querySelector('.CodeMirror')
            .CodeMirror.setValue('sequenceDiagram\nAlice->>Bob: Hello\nBob-->>Alice: Hi\n');
    });
    await expect.poll(title).toBe('\u2022 opened.mmd \u2014 Diagrammable');
    await page.evaluate(() => window.api.document.save());
    await expect.poll(title).toBe('opened.mmd \u2014 Diagrammable');
    expect(readFileSync(opened, 'utf8')).toBe(
        'sequenceDiagram\nAlice->>Bob: Hello\nBob-->>Alice: Hi\n'
    );

    // Save As adds the default extension.
    const copy = join(downloads, 'copy');
    await app.evaluate(({ dialog }, path) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: path });
    }, copy);
    await page.evaluate(() => window.api.document.saveAs());
    await expect.poll(() => existsSync(`${copy}.mmd`)).toBe(true);
    await expect.poll(title).toBe('copy.mmd \u2014 Diagrammable');
    expect(await page.evaluate(() => window.api.document.getRecent())).toHaveLength(2);

    // Only files from the recent list can be opened by path.
    expect(
        await page.evaluate((p) => window.api.document.openRecent(p), join(downloads, 'x'))
    ).toEqual({
        ok: false,
    });
});

test('a definition can be opened from an exported image and pasted from the clipboard', async () => {
    const title = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].title);
    const setText = (text) =>
        page.evaluate((t) => document.querySelector('.CodeMirror').CodeMirror.setValue(t), text);
    const answerDialogs = (response) =>
        app.evaluate(({ dialog }, r) => {
            dialog.showMessageBox = async () => ({ response: r });
        }, response);
    await answerDialogs(1); // "Don't Save" whenever asked

    // open the PNG exported earlier in this session
    await app.evaluate(
        ({ dialog }, path) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
        },
        join(downloads, 'diagram.png')
    );
    await page.evaluate(() => window.api.document.open());
    await expect(page.locator('#preview-container')).toContainText('Finish');
    await expect.poll(title).toBe('\u2022 Untitled \u2014 Diagrammable');

    // paste alt text from the clipboard
    await app.evaluate(({ clipboard }) =>
        clipboard.writeText('```mermaid\nsequenceDiagram\nZed->>Yan: pasted\n```')
    );
    await page.getByRole('button', { name: 'Paste definition' }).click();
    await expect(page.locator('#preview-container')).toContainText('Zed');
    expect(
        await page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.getValue())
    ).toBe('sequenceDiagram\nZed->>Yan: pasted\n');
    await setText('graph LR\nStart --> Finish');
});

test('tabs keep each diagram separate and can be switched and closed', async () => {
    const tablist = page.getByRole('tablist', { name: 'Open diagrams' });
    const tabs = tablist.getByRole('tab');
    const editorText = () =>
        page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.getValue());
    await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1 }); // Don't Save
    });

    // earlier tests left: the starting diagram, opened.mmd (saved as copy.mmd), and two untitled ones
    const before = await tabs.count();
    expect(before).toBeGreaterThanOrEqual(3);
    await tablist.getByRole('tab', { name: 'copy.mmd' }).click();
    await expect(tablist.getByRole('tab', { name: 'copy.mmd' })).toHaveAttribute(
        'aria-selected',
        'true'
    );
    expect(await editorText()).toContain('Bob-->>Alice: Hi');
    await expect(page.locator('#preview-container')).toContainText('Alice');

    // a new tab starts a fresh diagram without touching the others
    await page.getByRole('button', { name: 'New tab' }).click();
    await expect(tabs).toHaveCount(before + 1);
    expect(await editorText()).not.toContain('Bob-->>Alice');
    await tablist.getByRole('tab', { name: 'copy.mmd' }).click();
    expect(await editorText()).toContain('Bob-->>Alice: Hi');

    // arrow keys move through the tabs, one at a time, and focus follows
    const labels = tabs;
    const total = await labels.count();
    await labels.nth(0).click();
    await labels.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(labels.nth(1)).toBeFocused();
    await expect(labels.nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(labels.nth(2 % total)).toBeFocused();
    await expect(labels.nth(2 % total)).toHaveAttribute('aria-selected', 'true');
    await tablist.getByRole('tab', { name: 'copy.mmd' }).click();

    // closing a tab removes it
    await page.getByRole('button', { name: 'Close copy.mmd' }).click();
    await expect(tabs).toHaveCount(before);
    await expect(tablist.getByRole('tab', { name: 'copy.mmd' })).toHaveCount(0);
});

test('each tab remembers its own zoom, and the diagram can be fitted or reset', async () => {
    const tabs = page.getByRole('tablist', { name: 'Open diagrams' }).getByRole('tab');
    const zoom = page.getByRole('button', { name: 'Reset zoom to 100%' });
    const preview = page.locator('#preview-container');
    const insideView = () =>
        page.evaluate(() => {
            const box = document.querySelector('#graph-div').getBoundingClientRect();
            const view = document.querySelector('#preview-container').getBoundingClientRect();
            return (
                box.left >= view.left - 1 &&
                box.right <= view.right + 1 &&
                box.top >= view.top - 1 &&
                box.bottom <= view.bottom + 1
            );
        });

    // a new diagram starts fitted to the view
    await page.getByRole('button', { name: 'New tab' }).click();
    await expect(preview.locator('svg')).toBeVisible();
    const fitted = await zoom.textContent();
    await expect.poll(insideView).toBe(true);

    // keys zoom about the middle of the view
    await preview.focus();
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    await expect(zoom).not.toHaveText(fitted);
    const zoomedIn = await zoom.textContent();

    // wheel zoom works too, and the other tab keeps its own zoom
    const tabIndex = (await tabs.count()) - 1;
    await page.getByRole('button', { name: 'New tab' }).click();
    await expect(tabs).toHaveCount(tabIndex + 2);
    await expect(zoom).toHaveText(fitted);
    await tabs.nth(tabIndex).click();
    await expect(zoom).toHaveText(zoomedIn);

    await preview.hover();
    await page.mouse.wheel(0, -200);
    await expect(zoom).not.toHaveText(zoomedIn);

    // F fits again, 0 goes to 100%
    await preview.focus();
    await page.keyboard.press('f');
    await expect(zoom).toHaveText(fitted);
    await page.keyboard.press('0');
    await expect(zoom).toHaveText('100%');
    await page.getByRole('button', { name: 'Fit diagram to view' }).click();
    await expect(zoom).toHaveText(fitted);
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
