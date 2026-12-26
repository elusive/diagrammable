// The open document, owned by the main process: which file it is, the text it was last saved
// with, and the text the editor currently holds (pushed by the renderer on every change).
// Owning this here means native menu items, the window close button and the recovery draft all
// work from one source of truth, and the renderer can never choose a path to write to.
import { basename } from 'path';
import { definitionFromPng, definitionFromText } from '../shared/definition';
import { Channels } from '../shared/ipc-channels';
import {
    FileError,
    addRecent,
    clearDraft,
    isDefinitionImage,
    loadRecent,
    readDefinitionFromImage,
    readDiagramFile,
    readDraft,
    removeRecent,
    withDefaultExtension,
    writeDraft,
    writeFileAtomic,
} from './file-store';

const DEFAULT_DRAFT_DELAY_MS = 1000;
const OPEN_FILTERS = [
    { name: 'Diagrams and exported images', extensions: ['mmd', 'mermaid', 'png', 'svg'] },
    { name: 'Mermaid diagrams', extensions: ['mmd', 'mermaid'] },
    { name: 'Exported images', extensions: ['png', 'svg'] },
    { name: 'Text files', extensions: ['txt', 'md'] },
    { name: 'All files', extensions: ['*'] },
];
const FILTERS = [
    { name: 'Mermaid diagrams', extensions: ['mmd', 'mermaid'] },
    { name: 'Text files', extensions: ['txt', 'md'] },
    { name: 'All files', extensions: ['*'] },
];

/**
 * @param {object} deps
 * @param {{showOpenDialog, showSaveDialog, showMessageBox}} deps.dialog  Electron dialog, bound to a window
 * @param {{recent: string, draft: string}} deps.files  where the app keeps its own state
 * @param {string} deps.defaultName  suggested file name for a new document
 * @param {(channel: string, payload: unknown) => void} deps.send  push to the renderer
 * @param {(title: string) => void} deps.setTitle
 * @param {() => string} deps.newDocumentText  text of a fresh document
 * @param {(recent: string[]) => void} [deps.onRecentChanged]
 * @param {() => Promise<{png?: Uint8Array, text?: string}>} [deps.readClipboard]
 * @param {number} [deps.draftDelayMs]  how long edits settle before the draft is written
 */
export function createDocumentController(deps) {
    const { dialog, files, send, setTitle } = deps;
    const state = {
        path: null,
        savedContent: null, // null until the renderer reports its first text
        content: '',
    };
    let draftTimer = null;
    let recent = [];

    const name = () => (state.path ? basename(state.path) : 'Untitled');
    const isDirty = () => state.savedContent !== null && state.content !== state.savedContent;
    const snapshot = () => ({ path: state.path, name: name(), dirty: isDirty() });

    function publishState() {
        setTitle(`${isDirty() ? '\u2022 ' : ''}${name()} \u2014 Diagrammable`);
        send(Channels.DOC_STATE, snapshot());
    }

    async function refreshRecent(update) {
        recent = await update();
        deps.onRecentChanged?.(recent);
    }

    function scheduleDraft() {
        clearTimeout(draftTimer);
        draftTimer = setTimeout(flushDraft, deps.draftDelayMs ?? DEFAULT_DRAFT_DELAY_MS);
    }

    async function flushDraft() {
        clearTimeout(draftTimer);
        draftTimer = null;
        if (isDirty()) {
            await writeDraft(files.draft, { content: state.content, path: state.path }).catch(
                () => {}
            );
        } else {
            await clearDraft(files.draft);
        }
    }

    async function showError(message) {
        await dialog.showMessageBox({ type: 'error', message, buttons: ['OK'] });
    }

    function load(path, content) {
        state.path = path;
        state.content = content;
        state.savedContent = content;
        send(Channels.DOC_LOADED, { content, ...snapshot() });
        publishState();
        return flushDraft();
    }

    /** If there are unsaved changes, ask what to do. Resolves true when it is fine to go on. */
    async function confirmDiscard() {
        if (!isDirty()) return true;
        const { response } = await dialog.showMessageBox({
            type: 'warning',
            message: `Do you want to save the changes to ${name()}?`,
            detail: "Your changes will be lost if you don't save them.",
            buttons: ['Save', "Don't Save", 'Cancel'],
            defaultId: 0,
            cancelId: 2,
        });
        if (response === 2) return false;
        if (response === 0) return (await save()).ok;
        return true;
    }

    async function writeTo(path) {
        try {
            await writeFileAtomic(path, state.content);
        } catch (error) {
            await showError(error instanceof FileError ? error.message : 'Save failed.');
            return { ok: false };
        }
        state.path = path;
        state.savedContent = state.content;
        publishState();
        await flushDraft();
        await refreshRecent(() => addRecent(files.recent, path));
        return { ok: true, ...snapshot() };
    }

    async function saveAs() {
        const result = await dialog.showSaveDialog({
            defaultPath: state.path ?? deps.defaultName,
            filters: FILTERS,
        });
        if (result.canceled || !result.filePath) return { ok: false, canceled: true };
        return writeTo(withDefaultExtension(result.filePath));
    }

    async function save() {
        return state.path ? writeTo(state.path) : saveAs();
    }

    /** A document that has no file yet, holding text taken from somewhere else. */
    function loadAsUnsaved(content) {
        state.path = null;
        state.content = content;
        state.savedContent = '';
        send(Channels.DOC_LOADED, { content, ...snapshot() });
        publishState();
        return flushDraft();
    }

    async function openPath(path) {
        if (isDefinitionImage(path)) {
            // The definition inside an exported image opens as a new, unsaved diagram.
            let definition;
            try {
                definition = await readDefinitionFromImage(path);
            } catch (error) {
                await showError(error instanceof FileError ? error.message : 'Open failed.');
                return { ok: false };
            }
            await loadAsUnsaved(definition);
            return { ok: true, ...snapshot() };
        }
        let content;
        try {
            content = await readDiagramFile(path);
        } catch (error) {
            await refreshRecent(() => removeRecent(files.recent, path));
            await showError(error instanceof FileError ? error.message : 'Open failed.');
            return { ok: false };
        }
        await load(path, content);
        await refreshRecent(() => addRecent(files.recent, path));
        return { ok: true, ...snapshot() };
    }

    return {
        /** Called at startup; remembers the recent list for the menu. */
        async init() {
            recent = await loadRecent(files.recent);
            deps.onRecentChanged?.(recent);
            publishState();
        },

        getState: snapshot,
        getRecent: () => recent,
        save,
        saveAs,
        isDirty,

        /** The renderer reports the editor text. The first report is the baseline for "unsaved". */
        sync(content) {
            if (typeof content !== 'string') return;
            state.content = content;
            if (state.savedContent === null) state.savedContent = content;
            publishState();
            scheduleDraft();
        },

        async newDocument() {
            if (!(await confirmDiscard())) return { ok: false, canceled: true };
            await load(null, deps.newDocumentText());
            return { ok: true, ...snapshot() };
        },

        async open() {
            if (!(await confirmDiscard())) return { ok: false, canceled: true };
            const result = await dialog.showOpenDialog({
                properties: ['openFile'],
                filters: OPEN_FILTERS,
            });
            if (result.canceled || result.filePaths.length === 0) {
                return { ok: false, canceled: true };
            }
            return openPath(result.filePaths[0]);
        },

        /**
         * Starts a new unsaved diagram from the clipboard: an image exported from Diagrammable
         * (its embedded definition), or text, such as alt text copied from a document.
         */
        async pasteDefinition() {
            let clip;
            try {
                clip = (await deps.readClipboard?.()) ?? {};
            } catch {
                clip = {};
            }
            let definition = clip.png ? definitionFromPng(clip.png) : null;
            if (definition === null) definition = definitionFromText(clip.text);
            if (definition === null) {
                await showError(
                    clip.png
                        ? 'The image on the clipboard has no diagram definition in it. Only images exported from Diagrammable carry one.'
                        : 'There is no diagram text on the clipboard.'
                );
                return { ok: false };
            }
            if (!(await confirmDiscard())) return { ok: false, canceled: true };
            await loadAsUnsaved(definition);
            return { ok: true, ...snapshot() };
        },

        /** Only paths from the app's own recent list can be opened this way. */
        async openRecent(path) {
            if (typeof path !== 'string' || !recent.includes(path)) return { ok: false };
            if (!(await confirmDiscard())) return { ok: false, canceled: true };
            return openPath(path);
        },

        // ---- autosave recovery ----

        async getDraft() {
            const draft = await readDraft(files.draft);
            if (!draft || draft.content.trim() === '') return null;
            return { savedAt: draft.savedAt, name: draft.path ? basename(draft.path) : 'Untitled' };
        },

        async restoreDraft() {
            const draft = await readDraft(files.draft);
            if (!draft) return { ok: false };
            let saved = '';
            if (draft.path) {
                saved = await readDiagramFile(draft.path).catch(() => null);
            }
            // If the original file is gone the draft becomes an unsaved new document.
            state.path = saved === null ? null : draft.path;
            state.savedContent = saved ?? '';
            state.content = draft.content;
            send(Channels.DOC_LOADED, { content: draft.content, ...snapshot() });
            publishState();
            await flushDraft();
            return { ok: true, ...snapshot() };
        },

        async discardDraft() {
            await clearDraft(files.draft);
            return { ok: true };
        },

        /** For the window close button and Quit. Resolves true when the window may close. */
        async confirmClose() {
            if (!(await confirmDiscard())) return false;
            clearTimeout(draftTimer);
            await clearDraft(files.draft);
            return true;
        },
    };
}
