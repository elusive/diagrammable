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
        expect(controller.getState()).toEqual({ path: null, name: 'Untitled', dirty: false });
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
            { content: 'sequenceDiagram\nA->>B: hi\n', path, name: 'in.mmd', dirty: false },
        ]);
        expect(controller.getRecent()).toEqual([path]);
    });

    it('reports an unreadable file and drops it from the recent list', async () => {
        const path = join(dir, 'gone.mmd');
        writeFileSync(path, 'x');
        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [path] });
        await controller.open();
        rmSync(path);
        expect((await controller.openRecent(path)).ok).toBe(false);
        expect(controller.getRecent()).toEqual([]);
        expect(dialog.showMessageBox).toHaveBeenCalledWith(
            expect.objectContaining({ message: 'gone.mmd no longer exists.' })
        );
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

    it('Cancel keeps the document', async () => {
        choose(2);
        expect((await controller.newDocument()).canceled).toBe(true);
        expect(sent.some(([c]) => c === 'document:loaded')).toBe(false);
    });

    it("Don't Save discards the edits", async () => {
        choose(1);
        expect((await controller.newDocument()).ok).toBe(true);
        expect(controller.getState().dirty).toBe(false);
    });

    it('Save writes the file first, and stops if saving is cancelled', async () => {
        choose(0);
        dialog.showSaveDialog.mockResolvedValue({ canceled: true });
        expect((await controller.newDocument()).ok).toBe(false);

        choose(0);
        dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: join(dir, 's.mmd') });
        expect((await controller.newDocument()).ok).toBe(true);
        expect(readFileSync(join(dir, 's.mmd'), 'utf8')).toBe('edited');
    });

    it('closing asks the same question and clears the draft', async () => {
        choose(2);
        expect(await controller.confirmClose()).toBe(false);
        choose(1);
        expect(await controller.confirmClose()).toBe(true);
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
        expect(await next.getDraft()).toMatchObject({ name: 'Untitled' });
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

    it('asks before replacing unsaved work, and keeps it on Cancel', async () => {
        clip = { text: 'pie\n"a": 1' };
        controller.sync('edited');
        choose(2);
        expect((await controller.pasteDefinition()).canceled).toBe(true);
        expect(sent.some(([c]) => c === 'document:loaded')).toBe(false);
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
        controller.sync('graph TD\n  A --> B\n');
        choose(1);
        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [svg] });
        await controller.open();
        expect(sent.at(-2)[1].content).toBe('pie\n"a": 1\n');

        choose(1);
        dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [plain] });
        expect((await controller.open()).ok).toBe(false);
        expect(dialog.showMessageBox).toHaveBeenLastCalledWith(
            expect.objectContaining({ message: expect.stringMatching(/has no diagram definition/) })
        );
    });
});
