// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
    FileError,
    MAX_FILE_BYTES,
    MAX_RECENT,
    addRecent,
    clearDraft,
    loadRecent,
    loadWindowState,
    readDiagramFile,
    readDraft,
    removeRecent,
    saveWindowState,
    withDefaultExtension,
    writeDraft,
    writeFileAtomic,
} from './file-store';

let dir;
beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'diagrammable-store-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('readDiagramFile', () => {
    it('reads UTF-8, strips a BOM and normalises line endings', async () => {
        const path = join(dir, 'a.mmd');
        writeFileSync(path, '\ufeffgraph TD\r\nA-->B\rB-->C\n');
        expect(await readDiagramFile(path)).toBe('graph TD\nA-->B\nB-->C\n');
    });

    it('explains a missing file', async () => {
        await expect(readDiagramFile(join(dir, 'gone.mmd'))).rejects.toThrow(/no longer exists/);
    });

    it('refuses a folder, a huge file, a binary file and a relative path', async () => {
        const big = join(dir, 'big.mmd');
        writeFileSync(big, Buffer.alloc(MAX_FILE_BYTES + 1, 97));
        const bin = join(dir, 'bin.mmd');
        writeFileSync(bin, Buffer.from([0x89, 0x50, 0, 0x47]));
        await expect(readDiagramFile(dir)).rejects.toThrow(/not a file/);
        await expect(readDiagramFile(big)).rejects.toThrow(/too large/);
        await expect(readDiagramFile(bin)).rejects.toThrow(/not a text file/);
        await expect(readDiagramFile('relative.mmd')).rejects.toBeInstanceOf(FileError);
        await expect(readDiagramFile(undefined)).rejects.toBeInstanceOf(FileError);
    });
});

describe('writeFileAtomic', () => {
    it('writes the file and leaves no temporary file behind', async () => {
        const path = join(dir, 'out.mmd');
        await writeFileAtomic(path, 'one');
        await writeFileAtomic(path, 'two');
        expect(readFileSync(path, 'utf8')).toBe('two');
        expect(readdirSync(dir)).toEqual(['out.mmd']);
    });

    it('reports a failure without touching anything', async () => {
        await expect(writeFileAtomic(join(dir, 'missing', 'x.mmd'), 'x')).rejects.toThrow(
            /could not be saved/
        );
    });
});

describe('withDefaultExtension', () => {
    it('adds .mmd only when there is no extension', () => {
        expect(withDefaultExtension('/a/b')).toBe('/a/b.mmd');
        expect(withDefaultExtension('/a/b.txt')).toBe('/a/b.txt');
    });
});

describe('recent files', () => {
    it('puts the newest first, de-duplicates and caps the list', async () => {
        const file = join(dir, 'recent.json');
        for (let i = 0; i < MAX_RECENT + 3; i++) await addRecent(file, join(dir, `f${i}.mmd`));
        await addRecent(file, join(dir, 'f5.mmd'));
        const list = await loadRecent(file);
        expect(list).toHaveLength(MAX_RECENT);
        expect(list[0]).toBe(join(dir, 'f5.mmd'));
        expect(new Set(list).size).toBe(MAX_RECENT);
    });

    it('removes entries and ignores a corrupt file', async () => {
        const file = join(dir, 'recent.json');
        await addRecent(file, join(dir, 'a.mmd'));
        expect(await removeRecent(file, join(dir, 'a.mmd'))).toEqual([]);
        writeFileSync(file, '{not json');
        expect(await loadRecent(file)).toEqual([]);
        writeFileSync(file, JSON.stringify(['relative', 5, join(dir, 'ok.mmd')]));
        expect(await loadRecent(file)).toEqual([join(dir, 'ok.mmd')]);
    });
});

describe('draft', () => {
    it('round-trips every unsaved document and clears', async () => {
        const file = join(dir, 'draft.json');
        expect(await readDraft(file)).toBeNull();
        await writeDraft(file, {
            docs: [{ content: 'graph TD', path: join(dir, 'a.mmd') }, { content: 'pie' }],
            savedAt: 5,
        });
        expect(await readDraft(file)).toEqual({
            docs: [
                { content: 'graph TD', path: join(dir, 'a.mmd') },
                { content: 'pie', path: null },
            ],
            savedAt: 5,
        });
        await clearDraft(file);
        expect(await readDraft(file)).toBeNull();
    });

    it('still reads the older single-document format', async () => {
        const file = join(dir, 'draft.json');
        writeFileSync(file, JSON.stringify({ content: 'old', path: null, savedAt: 1 }));
        expect(await readDraft(file)).toEqual({
            docs: [{ content: 'old', path: null }],
            savedAt: 1,
        });
    });

    it('ignores malformed drafts', async () => {
        const file = join(dir, 'draft.json');
        writeFileSync(file, JSON.stringify({ content: 42 }));
        expect(await readDraft(file)).toBeNull();
        writeFileSync(file, JSON.stringify({ docs: [{ content: 1 }, null] }));
        expect(await readDraft(file)).toBeNull();
    });
});

describe('window state', () => {
    const displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }];
    const defaults = { width: 1600, height: 900, isMaximized: false };

    it('restores size, position and maximised state', async () => {
        const file = join(dir, 'w.json');
        await saveWindowState(file, { x: 100, y: 50, width: 1000, height: 700, isMaximized: true });
        expect(await loadWindowState(file, displays, defaults)).toEqual({
            x: 100,
            y: 50,
            width: 1000,
            height: 700,
            isMaximized: true,
        });
    });

    it('drops a position that is off every display, and enforces a minimum size', async () => {
        const file = join(dir, 'w.json');
        await saveWindowState(file, { x: 5000, y: 50, width: 100, height: 100 });
        expect(await loadWindowState(file, displays, defaults)).toEqual({
            width: 800,
            height: 600,
            isMaximized: false,
        });
    });

    it('falls back to the defaults', async () => {
        expect(await loadWindowState(join(dir, 'none.json'), displays, defaults)).toEqual(defaults);
    });
});
