// Everything the main process keeps on disk: diagram files, the recent-files list, the
// autosave recovery draft and the window bounds. Plain functions over explicit paths so they
// can be tested against a temporary directory.
import { promises as fs } from 'fs';
import { basename, dirname, extname, isAbsolute, join } from 'path';
import { definitionFromPng, definitionFromSvg } from '../shared/definition';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 50 * 1024 * 1024;
export const MAX_RECENT = 10;
export const DEFAULT_EXTENSION = '.mmd';

export class FileError extends Error {}

const normalizeNewlines = (text) => text.replace(/\r\n?/g, '\n');

/** Reads a diagram file as UTF-8 text with "\n" line endings. Throws FileError with a message fit to show. */
export async function readDiagramFile(path) {
    if (typeof path !== 'string' || !isAbsolute(path)) throw new FileError('Invalid file path.');
    let stat;
    try {
        stat = await fs.stat(path);
    } catch (error) {
        throw new FileError(
            error.code === 'ENOENT'
                ? `${basename(path)} no longer exists.`
                : `${basename(path)} could not be read (${error.code ?? 'unknown error'}).`
        );
    }
    if (!stat.isFile()) throw new FileError(`${basename(path)} is not a file.`);
    if (stat.size > MAX_FILE_BYTES) {
        throw new FileError(`${basename(path)} is too large to be a diagram (over 2 MB).`);
    }
    let buffer;
    try {
        buffer = await fs.readFile(path);
    } catch (error) {
        throw new FileError(
            `${basename(path)} could not be read (${error.code ?? 'unknown error'}).`
        );
    }
    if (buffer.includes(0)) throw new FileError(`${basename(path)} is not a text file.`);
    let text = buffer.toString('utf8');
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    return normalizeNewlines(text);
}

/** True for the exported image types that can carry a definition. */
export const isDefinitionImage = (path) => ['.png', '.svg'].includes(extname(path).toLowerCase());

/** Reads the Mermaid definition embedded in an exported PNG or SVG. */
export async function readDefinitionFromImage(path) {
    if (typeof path !== 'string' || !isAbsolute(path)) throw new FileError('Invalid file path.');
    let buffer;
    try {
        const stat = await fs.stat(path);
        if (!stat.isFile()) throw new FileError(`${basename(path)} is not a file.`);
        if (stat.size > MAX_IMAGE_BYTES) {
            throw new FileError(`${basename(path)} is too large to open.`);
        }
        buffer = await fs.readFile(path);
    } catch (error) {
        if (error instanceof FileError) throw error;
        throw new FileError(
            error.code === 'ENOENT'
                ? `${basename(path)} no longer exists.`
                : `${basename(path)} could not be read (${error.code ?? 'unknown error'}).`
        );
    }
    const definition =
        extname(path).toLowerCase() === '.svg'
            ? definitionFromSvg(buffer.toString('utf8'))
            : definitionFromPng(new Uint8Array(buffer));
    if (definition === null) {
        throw new FileError(
            `${basename(path)} has no diagram definition in it. Only images exported from Diagrammable carry one.`
        );
    }
    return definition;
}

export const pathExists = (path) =>
    fs.access(path).then(
        () => true,
        () => false
    );

/** Adds the default extension when the user typed a name without one. */
export function withDefaultExtension(path) {
    return extname(path) === '' ? path + DEFAULT_EXTENSION : path;
}

/** Writes through a temporary file in the same folder, so a failed write never truncates the original. */
export async function writeFileAtomic(path, text) {
    if (typeof path !== 'string' || !isAbsolute(path)) throw new FileError('Invalid file path.');
    const temp = join(dirname(path), `.${basename(path)}.${process.pid}.tmp`);
    try {
        await fs.writeFile(temp, text, 'utf8');
        await fs.rename(temp, path);
    } catch (error) {
        await fs.rm(temp, { force: true }).catch(() => {});
        throw new FileError(
            `${basename(path)} could not be saved (${error.code ?? 'unknown error'}).`
        );
    }
}

async function readJson(path) {
    try {
        return JSON.parse(await fs.readFile(path, 'utf8'));
    } catch {
        return undefined;
    }
}

async function writeJson(path, value) {
    await fs.mkdir(dirname(path), { recursive: true });
    await writeFileAtomic(path, JSON.stringify(value));
}

// ---- recent files -------------------------------------------------------------------------

export async function loadRecent(file) {
    const list = await readJson(file);
    if (!Array.isArray(list)) return [];
    return list.filter((p) => typeof p === 'string' && isAbsolute(p)).slice(0, MAX_RECENT);
}

export async function addRecent(file, path) {
    const list = [path, ...(await loadRecent(file)).filter((p) => p !== path)].slice(0, MAX_RECENT);
    await writeJson(file, list).catch(() => {});
    return list;
}

export async function removeRecent(file, path) {
    const list = (await loadRecent(file)).filter((p) => p !== path);
    await writeJson(file, list).catch(() => {});
    return list;
}

// ---- autosave recovery draft ----------------------------------------------------------------

/** `draft.docs` is every document with unsaved changes: `[{ path, content }]`. */
export async function writeDraft(file, draft) {
    await writeJson(file, {
        docs: draft.docs.map((d) => ({ content: d.content, path: d.path ?? null })),
        savedAt: draft.savedAt ?? Date.now(),
    });
}

export async function readDraft(file) {
    const raw = await readJson(file);
    if (!raw) return null;
    // Older versions stored a single document as { content, path }.
    const list = Array.isArray(raw.docs) ? raw.docs : [raw];
    const docs = list
        .filter((d) => d && typeof d.content === 'string')
        .map((d) => ({
            content: d.content,
            path: typeof d.path === 'string' && isAbsolute(d.path) ? d.path : null,
        }));
    if (docs.length === 0) return null;
    return { docs, savedAt: Number.isFinite(raw.savedAt) ? raw.savedAt : null };
}

export async function clearDraft(file) {
    await fs.rm(file, { force: true }).catch(() => {});
}

// ---- window bounds -----------------------------------------------------------------------

const MIN_WIDTH = 800;
const MIN_HEIGHT = 600;

export async function loadWindowState(file, displays, defaults) {
    const saved = await readJson(file);
    if (!saved || ![saved.width, saved.height].every(Number.isFinite)) return { ...defaults };
    const state = {
        width: Math.max(MIN_WIDTH, Math.round(saved.width)),
        height: Math.max(MIN_HEIGHT, Math.round(saved.height)),
        isMaximized: saved.isMaximized === true,
    };
    // Only restore the position if the window would still be on a connected display.
    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        const visible = displays.some(({ workArea: a }) => {
            return (
                saved.x < a.x + a.width - 50 &&
                saved.x + state.width > a.x + 50 &&
                saved.y >= a.y - 10 &&
                saved.y < a.y + a.height - 50
            );
        });
        if (visible) {
            state.x = Math.round(saved.x);
            state.y = Math.round(saved.y);
        }
    }
    return state;
}

export async function saveWindowState(file, state) {
    await writeJson(file, state).catch(() => {});
}
