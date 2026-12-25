// Saving exported images and putting things on the clipboard. The renderer hands over bytes;
// everything that touches the disk or the clipboard happens here, after checking the bytes
// are what they claim to be.
import { promises as fs } from 'fs';
import { basename, extname } from 'path';
import { FileError, writeFileAtomic } from './file-store';

export const MAX_EXPORT_BYTES = 100 * 1024 * 1024;
const MAX_TEXT_CHARS = 5 * 1024 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const KINDS = {
    png: { extension: '.png', filter: { name: 'PNG image', extensions: ['png'] } },
    svg: { extension: '.svg', filter: { name: 'SVG image', extensions: ['svg'] } },
};

const toBuffer = (data) => {
    if (!(data instanceof Uint8Array)) return null;
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
};

export function isPngBuffer(buffer) {
    return buffer.length > 8 && PNG_SIGNATURE.every((b, i) => buffer[i] === b);
}

export function isSvgBuffer(buffer) {
    const head = buffer.subarray(0, 2048).toString('utf8');
    return /<svg[\s>]/.test(head);
}

const exists = (path) =>
    fs.access(path).then(
        () => true,
        () => false
    );

/** Returns a clean file name suggestion: no folders, the right extension. */
export function suggestedFileName(name, kind) {
    const { extension } = KINDS[kind];
    const base = Array.from(basename(String(name ?? '')))
        .filter((ch) => ch.codePointAt(0) >= 0x20 && !'<>:"/\\|?*'.includes(ch))
        .join('');
    const stem = base.slice(0, base.length - extname(base).length) || 'diagram';
    return `${stem.slice(0, 100)}${extension}`;
}

/**
 * @param {{dialog: {showSaveDialog, showMessageBox}, clipboard: {write, writeText}, createImageItem: (png: Buffer) => any, defaultDir: () => string}} deps
 */
export function createExportService({ dialog, clipboard, createImageItem, defaultDir }) {
    const fail = async (message) => {
        await dialog.showMessageBox({ type: 'error', message, buttons: ['OK'] });
        return { ok: false };
    };

    return {
        async save({ kind, data, name } = {}) {
            const spec = KINDS[kind];
            const buffer = toBuffer(data);
            if (!spec || !buffer || buffer.length === 0 || buffer.length > MAX_EXPORT_BYTES) {
                return { ok: false };
            }
            const valid = kind === 'png' ? isPngBuffer(buffer) : isSvgBuffer(buffer);
            if (!valid) return { ok: false };

            const result = await dialog.showSaveDialog({
                defaultPath: `${defaultDir()}/${suggestedFileName(name, kind)}`,
                filters: [spec.filter],
            });
            if (result.canceled || !result.filePath) return { ok: false, canceled: true };
            let path = result.filePath;
            if (extname(path).toLowerCase() !== spec.extension) {
                path += spec.extension;
                // The dialog only checked the name the user typed, not the one we made from it.
                if (await exists(path)) {
                    const { response } = await dialog.showMessageBox({
                        type: 'question',
                        message: `${basename(path)} already exists. Do you want to replace it?`,
                        buttons: ['Replace', 'Cancel'],
                        defaultId: 1,
                        cancelId: 1,
                    });
                    if (response !== 0) return { ok: false, canceled: true };
                }
            }
            try {
                await writeFileAtomic(path, buffer);
            } catch (error) {
                return fail(error instanceof FileError ? error.message : 'Export failed.');
            }
            return { ok: true, path, name: basename(path) };
        },

        async copyImage(data) {
            const buffer = toBuffer(data);
            if (!buffer || buffer.length > MAX_EXPORT_BYTES || !isPngBuffer(buffer)) {
                return { ok: false };
            }
            await clipboard.write([createImageItem(buffer)]);
            return { ok: true };
        },

        async copyText(text) {
            if (typeof text !== 'string' || text.length > MAX_TEXT_CHARS) return { ok: false };
            await clipboard.writeText(text);
            return { ok: true };
        },
    };
}
