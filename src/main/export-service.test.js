// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createExportService, suggestedFileName } from './export-service';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const SVG = new TextEncoder().encode('<?xml version="1.0"?><svg xmlns="x"></svg>');

let dir;
let dialog;
let clipboard;
let service;
beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'diagrammable-export-'));
    dialog = {
        showSaveDialog: vi.fn(async () => ({ canceled: false, filePath: join(dir, 'out') })),
        showMessageBox: vi.fn(async () => ({ response: 0 })),
    };
    clipboard = { write: vi.fn(async () => {}), writeText: vi.fn(async () => {}) };
    service = createExportService({
        dialog,
        clipboard,
        createImageItem: (png) => ({ png }),
        defaultDir: () => dir,
    });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('suggestedFileName', () => {
    it('keeps a stem, forces the extension and drops folders and bad characters', () => {
        expect(suggestedFileName('flow.mmd', 'png')).toBe('flow.png');
        expect(suggestedFileName('architecture.v2.mmd', 'svg')).toBe('architecture.v2.svg');
        expect(suggestedFileName('../../etc/pass:wd', 'svg')).toBe('passwd.svg');
        expect(suggestedFileName('', 'png')).toBe('diagram.png');
        expect(suggestedFileName(undefined, 'svg')).toBe('diagram.svg');
    });
});

describe('save', () => {
    it('writes the bytes to the chosen path with the right extension', async () => {
        const result = await service.save({ kind: 'png', data: PNG, name: 'x' });
        expect(result).toMatchObject({ ok: true, name: 'out.png' });
        expect(Array.from(readFileSync(join(dir, 'out.png')))).toEqual(Array.from(PNG));
        expect(dialog.showSaveDialog).toHaveBeenCalledWith(
            expect.objectContaining({ defaultPath: `${dir}/x.png` })
        );
    });

    it('saves SVG text and keeps a typed .svg extension', async () => {
        dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: join(dir, 'a.SVG') });
        expect((await service.save({ kind: 'svg', data: SVG })).ok).toBe(true);
        expect(existsSync(join(dir, 'a.SVG'))).toBe(true);
    });

    it('does nothing when the dialog is cancelled', async () => {
        dialog.showSaveDialog.mockResolvedValue({ canceled: true });
        expect(await service.save({ kind: 'png', data: PNG })).toEqual({
            ok: false,
            canceled: true,
        });
    });

    it.each([
        ['an unknown kind', { kind: 'exe', data: PNG }],
        ['text instead of bytes', { kind: 'png', data: 'abc' }],
        ['bytes that are not a PNG', { kind: 'png', data: SVG }],
        ['bytes that are not an SVG', { kind: 'svg', data: PNG }],
        ['no bytes', { kind: 'png', data: new Uint8Array() }],
        ['nothing', undefined],
    ])('refuses %s without opening a dialog', async (_label, request) => {
        expect(await service.save(request)).toEqual({ ok: false });
        expect(dialog.showSaveDialog).not.toHaveBeenCalled();
    });

    it('tells the user when the file cannot be written', async () => {
        dialog.showSaveDialog.mockResolvedValue({
            canceled: false,
            filePath: join(dir, 'missing', 'x.png'),
        });
        expect((await service.save({ kind: 'png', data: PNG })).ok).toBe(false);
        expect(dialog.showMessageBox).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'error' })
        );
    });
});

describe('replacing files', () => {
    it('asks before replacing a file that only exists once the extension is added', async () => {
        writeFileSync(join(dir, 'out.png'), 'old');
        dialog.showMessageBox.mockResolvedValueOnce({ response: 1 });
        expect(await service.save({ kind: 'png', data: PNG })).toEqual({
            ok: false,
            canceled: true,
        });
        expect(readFileSync(join(dir, 'out.png'), 'utf8')).toBe('old');

        dialog.showMessageBox.mockResolvedValueOnce({ response: 0 });
        expect((await service.save({ kind: 'png', data: PNG })).ok).toBe(true);
        expect(readFileSync(join(dir, 'out.png')).length).toBe(PNG.length);
    });

    it('does not ask again when the dialog already confirmed the exact path', async () => {
        writeFileSync(join(dir, 'exact.png'), 'old');
        dialog.showSaveDialog.mockResolvedValue({
            canceled: false,
            filePath: join(dir, 'exact.png'),
        });
        expect((await service.save({ kind: 'png', data: PNG })).ok).toBe(true);
        expect(dialog.showMessageBox).not.toHaveBeenCalled();
    });
});

describe('clipboard', () => {
    it('copies a PNG as an image and refuses other data', async () => {
        expect(await service.copyImage(PNG)).toEqual({ ok: true });
        expect(clipboard.write).toHaveBeenCalledTimes(1);
        expect(Array.from(clipboard.write.mock.calls[0][0][0].png)).toEqual(Array.from(PNG));
        expect(await service.copyImage(SVG)).toEqual({ ok: false });
        expect(await service.copyImage('x')).toEqual({ ok: false });
        expect(clipboard.write).toHaveBeenCalledTimes(1);
    });

    it('copies text only', async () => {
        expect(await service.copyText('graph TD')).toEqual({ ok: true });
        expect(clipboard.writeText).toHaveBeenCalledWith('graph TD');
        expect(await service.copyText(42)).toEqual({ ok: false });
    });
});
