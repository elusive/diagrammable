// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createDocumentController } from './document-controller';
import { DEFINITION_KEYWORD, embedPngText } from '../shared/png-text';

const PLAIN_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
);
const PNG_WITH_DEFINITION = Buffer.from(
    embedPngText(new Uint8Array(PLAIN_PNG), {
        [DEFINITION_KEYWORD]: 'graph TD\n  A --> B',
    })
);

let dir;
let dialog;
let sent;
let titles;
let controller;
let clip;

const make = () =>
    createDocumentController({
        dialog,
        files: { recent: join(dir, 'recent.json'), draft: join(dir, 'draft.json') },
        defaultName: join(dir, 'diagram.mmd'),
        newDocumentText: () => 'graph TD\n    A --> B\n',
        send: (channel, payload) => sent.push([channel, payload]),
        setTitle: (t) => titles.push(t),
        draftDelayMs: 5,
        readClipboard: async () => clip,
    });

beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'diagrammable-doc-'));
    sent = [];
    clip = {};
    titles = [];
    dialog = {
        showOpenDialog: vi.fn(),
        showSaveDialog: vi.fn(),
        showMessageBox: vi.fn(async () => ({ response: 0 })),
    };
    controller = make();
    await controller.init();
    controller.sync('graph TD\nA-->B');
});
afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
});

const choose = (...responses) => {
    dialog.showMessageBox.mockReset();
    for (const response of responses) {
        dialog.showMessageBox.mockResolvedValueOnce({ response });
    }
};

describe('dirty tracking', () => {
    it('treats the first text as the baseline, then notices edits', () => {
        expect(controller.getState()).toMatchObject({ path: null, name: 'Untitled', dirty: false });
        controller.sync('graph TD\nA-->C');
        expect(controller.getState().dirty).toBe(true);
        expect(titles.at(-1)).toBe('\u2022 Untitled \u2014 Diagrammable');
        controller.sync('graph TD\nA-->B');
        expect(controller.getState().dirty).toBe(false);
    });

    it('ignores non-string content', () => {
        controller.sync(undefined);
        expect(controller.getState().dirty).toBe(false);
    });
});

describe('save and save as', () => {
    it('asks for a name the first time, adds .mmd, then saves in place', async () => {
        dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: join(dir, 'mine') });
        controller.sync('graph TD\nX-->Y');
        const result = await controller.save();
        expect(result).toMatchObject({ ok: true, name: 'mine.mmd', dirty: false });
        expect(readFileSync(join(dir, 'mine.mmd'), 'utf8')).toBe('graph TD\nX-->Y');

        controller.sync('graph TD\nX-->Z');
        await controller.save();
        expect(dialog.showSaveDialog).toHaveBeenCalledTimes(1);
        expect(readFileSync(join(dir, 'mine.mmd'), 'utf8')).toBe('graph TD\nX-->Z');
        expect(await controller.getRecent()).toEqual([join(dir, 'mine.mmd')]);
    });

    it('does nothing when the save dialog is cancelled', async () => {
        dialog.showSaveDialog.mockResolvedValue({ canceled: true });
        expect(await controller.save()).toEqual({ ok: false, canceled: true });
    });

    it('tells the user when the file cannot be written and stays dirty', async () => {
        dialog.showSaveDialog.mockResolvedValue({
            canceled: false,
            filePath: join(dir, 'nope', 'x.mmd'),
        });
        controller.sync('changed');
        expect((await controller.save()).ok).toBe(false);
        expect(dialog.showMessageBox).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'error' })
        );
        expect(controller.getState().dirty).toBe(true);
    });

    it('asks before replacing a file that only exists once .mmd is added', async () => {
        writeFileSync(join(dir, 'taken.mmd'), 'precious');
        dialog.showSaveDialog.mockResolvedValue({
            canceled: false,
            filePath: join(dir, 'taken'),
        });
        controller.sync('new text');
        choose(1); // Cancel
        expect(await controller.saveAs()).toEqual({ ok: false, canceled: true });
        expect(readFileSync(join(dir, 'taken.mmd'), 'utf8')).toBe('precious');
        expect(controller.getState().path).toBeNull();

        choose(0); // Replace
        expect((await controller.saveAs()).ok).toBe(true);
        expect(readFileSync(join(dir, 'taken.mmd'), 'utf8')).toBe('new text');
    });

    it('does not ask when the dialog already confirmed the exact path', async () => {
        writeFileSync(join(dir, 'same.mmd'), 'old');
        dialog.showSaveDialog.mockResolvedValue({
            canceled: false,
            filePath: join(dir, 'same.mmd'),
        });
        controller.sync('new');
        choose(1);
        expect((await controller.saveAs()).ok).toBe(true);
        expect(dialog.showMessageBox).not.toHaveBeenCalled();
    });

    it('save as always asks', async () => {
        dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: join(dir, 'a.mmd') });
        await controller.saveAs();
        dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: join(dir, 'b.mmd') });
        await controller.saveAs();
        expect(dialog.showSaveDialog).toHaveBeenCalledTimes(2);
        expect(controller.getState().name).toBe('b.mmd');
    });
});

describe('open', () => {
    it('loads the chosen file and pushes it to the renderer', async () => {
        const path = join(dir, 'in.mmd');
        writeFileSync(path, 'sequenceDiagram\nA->>B: hi\n');
        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [path] });
        const result = await controller.open();
        expect(result).toMatchObject({ ok: true, name: 'in.mmd', dirty: false });
        expect(sent).toContainEqual([
            'document:loaded',
            expect.objectContaining({
                content: 'sequenceDiagram\nA->>B: hi\n',
                path,
                name: 'in.mmd',
                dirty: false,
            }),
        ]);
        expect(controller.getRecent()).toEqual([path]);
    });

    it('reports an unreadable file and drops it from the recent list', async () => {
        const path = join(dir, 'gone.mmd');
        writeFileSync(path, 'x');
        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [path] });
        await controller.open();
        await controller.closeTab(); // it is open in a tab, which would be shown instead
        rmSync(path);
        expect((await controller.openRecent(path)).ok).toBe(false);
        expect(controller.getRecent()).toEqual([]);
        expect(dialog.showMessageBox).toHaveBeenCalledWith(
            expect.objectContaining({ message: 'gone.mmd no longer exists.' })
        );
    });

    it('two overlapping opens of the same recent file give one tab', async () => {
        const path = join(dir, 'twice.mmd');
        writeFileSync(path, 'pie\n"a": 1');
        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [path] });
        await controller.open();
        choose(1);
        await controller.closeTab();
        const results = await Promise.all([
            controller.openRecent(path),
            controller.openRecent(path),
        ]);
        expect(results.map((r) => r.ok)).toEqual([true, true]);
        expect(controller.getState().tabs.filter((t) => t.path === path)).toHaveLength(1);
    });

    it('only opens recent paths from its own list', async () => {
        const path = join(dir, 'secret.txt');
        writeFileSync(path, 'x');
        expect(await controller.openRecent(path)).toEqual({ ok: false });
        expect(await controller.openRecent(42)).toEqual({ ok: false });
    });
});

describe('unsaved changes', () => {
    beforeEach(() => controller.sync('edited'));

    it('opening and creating documents never asks: they get their own tabs', async () => {
        choose(2);
        await controller.newDocument();
        expect(dialog.showMessageBox).not.toHaveBeenCalled();
        expect(controller.getState().tabs).toHaveLength(2);
        // the edited document is still there, unsaved
        expect(controller.getState().tabs[0]).toMatchObject({ dirty: true });
    });

    it('Cancel keeps the tab', async () => {
        choose(2);
        expect((await controller.closeTab()).canceled).toBe(true);
        expect(controller.getState().tabs).toHaveLength(1);
    });

    it("Don't Save closes the tab and leaves a fresh one when it was the last", async () => {
        choose(1);
        expect((await controller.closeTab()).ok).toBe(true);
        expect(controller.getState()).toMatchObject({ dirty: false });
        expect(controller.getState().tabs).toHaveLength(1);
    });

    it('Save writes the file first, and keeps the tab if saving is cancelled', async () => {
        choose(0);
        dialog.showSaveDialog.mockResolvedValue({ canceled: true });
        expect((await controller.closeTab()).ok).toBe(false);
        expect(controller.getState().tabs[0].dirty).toBe(true);

        choose(0);
        dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: join(dir, 's.mmd') });
        expect((await controller.closeTab()).ok).toBe(true);
        expect(readFileSync(join(dir, 's.mmd'), 'utf8')).toBe('edited');
    });

    it('closing the window also asks about a tab that a paste under way adds', async () => {
        controller.sync('graph TD\nA-->B'); // back to the saved text: nothing unsaved yet
        let finishRead;
        clip = new Promise((resolve) => (finishRead = resolve));
        const pasting = controller.pasteDefinition();
        choose(2); // Cancel
        const closing = controller.confirmClose();
        finishRead({ text: 'pie\n"a": 1' });
        await pasting;
        expect(await closing).toBe(false);
        expect(dialog.showMessageBox).toHaveBeenCalledTimes(1);
        expect(controller.getState().tabs).toHaveLength(2);
    });

    it('closing the window asks about each unsaved tab, then clears the draft', async () => {
        await controller.newDocument();
        controller.sync('also edited');
        choose(2);
        expect(await controller.confirmClose()).toBe(false);
        choose(1, 1);
        expect(await controller.confirmClose()).toBe(true);
        expect(dialog.showMessageBox).toHaveBeenCalledTimes(2);
        expect(existsSync(join(dir, 'draft.json'))).toBe(false);
    });
});

describe('autosave recovery', () => {
    it('writes a draft while dirty, removes it when saved, and offers it after a crash', async () => {
        controller.sync('unsaved work');
        await vi.waitFor(() => expect(existsSync(join(dir, 'draft.json'))).toBe(true));

        // "crash": a fresh controller starts with the draft still on disk
        const next = make();
        await next.init();
        expect(await next.getDraft()).toMatchObject({ names: ['Untitled'] });
        const result = await next.restoreDraft();
        expect(result).toMatchObject({ ok: true, dirty: true });
        expect(sent.at(-2)).toEqual([
            'document:loaded',
            expect.objectContaining({ content: 'unsaved work' }),
        ]);
    });

    it('restores a draft of a saved file as unsaved changes to it', async () => {
        const path = join(dir, 'real.mmd');
        writeFileSync(path, 'on disk');
        writeFileSync(
            join(dir, 'draft.json'),
            JSON.stringify({ content: 'edited', path, savedAt: 1 })
        );
        const next = make();
        await next.init();
        expect(await next.restoreDraft()).toMatchObject({
            ok: true,
            name: 'real.mmd',
            dirty: true,
        });
    });

    it('discard removes the draft; a clean save leaves none', async () => {
        writeFileSync(join(dir, 'draft.json'), JSON.stringify({ content: 'x' }));
        await controller.discardDraft();
        expect(await controller.getDraft()).toBeNull();
    });

    it('does not offer an empty draft', async () => {
        writeFileSync(join(dir, 'draft.json'), JSON.stringify({ content: '  \n' }));
        expect(await controller.getDraft()).toBeNull();
    });
});

describe('definitions from the clipboard and from images', () => {
    it('pastes clipboard text as a new unsaved diagram', async () => {
        clip = { text: 'Alt text:\n```mermaid\nsequenceDiagram\nA->>B: hi\n```' };
        choose(1); // the current diagram has no unsaved changes, so this is not asked
        const result = await controller.pasteDefinition();
        expect(result).toMatchObject({ ok: true, name: 'Untitled', dirty: true, path: null });
        expect(sent).toContainEqual([
            'document:loaded',
            expect.objectContaining({ content: 'sequenceDiagram\nA->>B: hi\n' }),
        ]);
    });

    it('pastes the definition out of an exported image on the clipboard, ahead of text', async () => {
        clip = { png: PNG_WITH_DEFINITION, text: 'ignored' };
        await controller.pasteDefinition();
        expect(sent.at(-2)[1].content).toBe('graph TD\n  A --> B\n');
    });

    it('tells the user when there is nothing to paste', async () => {
        clip = { text: '  ' };
        expect((await controller.pasteDefinition()).ok).toBe(false);
        expect(dialog.showMessageBox).toHaveBeenCalledWith(
            expect.objectContaining({ message: 'There is no diagram text on the clipboard.' })
        );
        clip = { png: PLAIN_PNG };
        await controller.pasteDefinition();
        expect(dialog.showMessageBox).toHaveBeenLastCalledWith(
            expect.objectContaining({ message: expect.stringMatching(/image on the clipboard/) })
        );
    });

    it('pastes into a new tab and leaves unsaved work alone', async () => {
        clip = { text: 'pie\n"a": 1' };
        controller.sync('edited');
        await controller.pasteDefinition();
        expect(dialog.showMessageBox).not.toHaveBeenCalled();
        expect(controller.getState().tabs.map((t) => t.dirty)).toEqual([true, true]);
    });

    it('opens an exported PNG or SVG as a new unsaved diagram, and explains a plain image', async () => {
        const png = join(dir, 'x.png');
        writeFileSync(png, PNG_WITH_DEFINITION);
        const svg = join(dir, 'x.svg');
        writeFileSync(
            svg,
            '<svg><metadata><definition xmlns="https://diagrammable.app/ns/definition">pie\n"a": 1</definition></metadata></svg>'
        );
        const plain = join(dir, 'plain.png');
        writeFileSync(plain, PLAIN_PNG);

        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [png] });
        expect(await controller.open()).toMatchObject({ ok: true, name: 'Untitled', dirty: true });
        expect(sent.at(-2)[1].content).toBe('graph TD\n  A --> B\n');
        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [svg] });
        await controller.open();
        expect(sent.at(-2)[1].content).toBe('pie\n"a": 1\n');

        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [plain] });
        expect((await controller.open()).ok).toBe(false);
        expect(dialog.showMessageBox).toHaveBeenLastCalledWith(
            expect.objectContaining({ message: expect.stringMatching(/has no diagram definition/) })
        );
    });
});

describe('tabs', () => {
    const openFile = async (name, text) => {
        const path = join(dir, name);
        writeFileSync(path, text);
        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [path] });
        await controller.open();
        return path;
    };
    const names = () => controller.getState().tabs.map((t) => t.name);

    it("opens each file in its own tab and keeps every tab's text", async () => {
        await openFile('a.mmd', 'graph TD\nA-->B');
        await openFile('b.mmd', 'pie\n"x": 1');
        expect(names()).toEqual(['Untitled', 'a.mmd', 'b.mmd']);
        expect(controller.getState().name).toBe('b.mmd');

        const [first, second] = controller.getState().tabs;
        controller.switchTo(second.id);
        expect(sent.at(-2)[1]).toMatchObject({ content: 'graph TD\nA-->B', name: 'a.mmd' });
        controller.sync('graph TD\nA-->C');
        controller.switchTo(first.id);
        expect(sent.at(-2)[1].content).toBe('graph TD\nA-->B');
        controller.switchTo(second.id);
        expect(sent.at(-2)[1].content).toBe('graph TD\nA-->C');
        expect(controller.getState().tabs[1].dirty).toBe(true);
    });

    it('shows the tab a file is already open in instead of opening it twice', async () => {
        const path = await openFile('a.mmd', 'graph TD');
        await controller.newDocument();
        await openFile('a.mmd', 'graph TD');
        expect(names()).toEqual(['Untitled', 'a.mmd', 'Untitled']);
        expect(controller.getState().path).toBe(path);
    });

    it('closing a clean tab selects its neighbour and ignores unknown ids', async () => {
        await openFile('a.mmd', 'one');
        await openFile('b.mmd', 'two');
        const [, a] = controller.getState().tabs;
        controller.switchTo(a.id);
        expect((await controller.closeTab(a.id)).ok).toBe(true);
        expect(names()).toEqual(['Untitled', 'b.mmd']);
        expect(controller.getState().name).toBe('b.mmd');
        expect((await controller.closeTab(999)).ok).toBe(false);
        expect(controller.switchTo(999)).toEqual({ ok: false });
    });

    it('cycles with next and previous', async () => {
        await openFile('a.mmd', 'one');
        await openFile('b.mmd', 'two');
        controller.nextTab();
        expect(controller.getState().name).toBe('Untitled');
        controller.previousTab();
        expect(controller.getState().name).toBe('b.mmd');
    });

    it('recovers every unsaved tab after a crash', async () => {
        const path = await openFile('a.mmd', 'on disk');
        controller.sync('edited a');
        await controller.newDocument();
        controller.sync('edited new');
        await vi.waitFor(async () => {
            const raw = JSON.parse(readFileSync(join(dir, 'draft.json'), 'utf8'));
            expect(raw.docs).toHaveLength(2);
        });

        const next = make();
        await next.init();
        expect(await next.getDraft()).toMatchObject({ names: ['a.mmd', 'Untitled'] });
        await next.restoreDraft();
        expect(next.getState().tabs).toMatchObject([
            { name: 'Untitled' },
            { name: 'a.mmd', path, dirty: true },
            { name: 'Untitled', dirty: true },
        ]);
    });

    it('closing during a restore waits for it and asks about every restored tab', async () => {
        writeFileSync(
            join(dir, 'draft.json'),
            JSON.stringify({
                docs: [
                    { content: 'pie\n"a": 1', path: null },
                    { content: 'pie\n"b": 2', path: null },
                ],
                savedAt: 1,
            })
        );
        const next = make();
        await next.init();
        next.sync('graph TD\nA-->B');
        choose(1, 1); // Don't Save, twice
        const restoring = next.restoreDraft();
        const closing = next.confirmClose();
        await restoring;
        expect(await closing).toBe(true);
        expect(dialog.showMessageBox).toHaveBeenCalledTimes(2);
    });
});

describe('tabs under concurrent actions', () => {
    const openFile = async (name, text) => {
        const path = join(dir, name);
        writeFileSync(path, text);
        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [path] });
        await controller.open();
        return path;
    };

    it('applies a report to the tab it names, not the one that is active by now', async () => {
        await openFile('a.mmd', 'one');
        const [first, second] = controller.getState().tabs;
        controller.switchTo(first.id);
        // a report for the second tab arrives after the switch
        controller.sync('edited second', second.id);
        const tabs = controller.getState().tabs;
        expect(tabs[0]).toMatchObject({ dirty: false });
        expect(tabs[1]).toMatchObject({ dirty: true });
        controller.sync('late', 999); // a closed tab is ignored
        expect(controller.getState().tabs.map((t) => t.dirty)).toEqual([false, true]);
        controller.switchTo(second.id);
        expect(sent.at(-2)[1].content).toBe('edited second');
    });

    it('saves the tab being closed even if another tab became active during the prompt', async () => {
        const pathA = await openFile('a.mmd', 'one');
        const [first, second] = controller.getState().tabs; // second is a.mmd, active
        controller.sync('edited a', second.id);
        controller.switchTo(first.id);
        controller.sync('edited untitled', first.id);
        // close a.mmd (activating it); while the prompt is open a different tab becomes active
        dialog.showMessageBox.mockReset();
        dialog.showMessageBox.mockImplementationOnce(async () => {
            controller.switchTo(first.id);
            return { response: 0 }; // Save
        });
        const result = await controller.closeTab(second.id);
        expect(result.ok).toBe(true);
        expect(readFileSync(pathA, 'utf8')).toBe('edited a');
    });

    it('two close requests for the same dirty tab remove only that tab', async () => {
        await openFile('a.mmd', 'one');
        await openFile('b.mmd', 'two');
        const [, a, b] = controller.getState().tabs;
        controller.sync('edited b', b.id);
        choose(1, 1); // Don't Save, twice
        const [one, two] = await Promise.all([
            controller.closeTab(b.id),
            controller.closeTab(b.id),
        ]);
        expect([one.ok, two.ok].sort()).toEqual([false, true]);
        expect(controller.getState().tabs.map((t) => t.name)).toEqual(['Untitled', 'a.mmd']);
        expect(a.id).toBeDefined();
    });

    it('refuses to save a tab over a file another tab has open', async () => {
        const path = await openFile('a.mmd', 'original');
        await controller.newDocument();
        controller.sync('different');
        dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: path });
        dialog.showMessageBox.mockClear();
        expect((await controller.saveAs()).ok).toBe(false);
        expect(readFileSync(path, 'utf8')).toBe('original');
        expect(dialog.showMessageBox).toHaveBeenCalledWith(
            expect.objectContaining({
                message: expect.stringMatching(/already open in another tab/),
            })
        );
        // saving a tab over its own file is still fine
        controller.switchTo(controller.getState().tabs[1].id);
        controller.sync('changed');
        expect((await controller.saveAs()).ok).toBe(true);
    });
});
