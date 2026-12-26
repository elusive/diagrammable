// The open documents (one per tab), owned by the main process: for each, which file it is, the
// text it was last saved with, and the text the editor holds (pushed by the renderer on every
// change for the active tab). Owning this here means native menu items, the window close
// button and the recovery draft all work from one source of truth, and the renderer can never
// choose a path to write to.
import { basename } from 'path';
import { definitionFromPng, definitionFromText } from '../shared/definition';
import { Channels } from '../shared/ipc-channels';
import {
    FileError,
    addRecent,
    clearDraft,
    isDefinitionImage,
    loadRecent,
    pathExists,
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
    let nextId = 1;
    const makeDoc = (path, content, savedContent) => ({
        id: nextId++,
        path,
        content,
        savedContent, // null until the renderer reports its first text
    });
    // There is always at least one tab.
    const docs = [makeDoc(null, '', null)];
    let active = docs[0];
    let draftTimer = null;
    let recent = [];
    // While a draft is being restored, the file on disk is the only full copy of the tabs not
    // yet reopened, so nothing may overwrite it until every entry is back.
    let restoring = false;
    // Opens and pastes still reading a file or the clipboard. Closing the window waits for
    // them, since each may be about to add an unsaved tab that must be asked about too.
    const operations = new Set();
    const track = (promise) => {
        operations.add(promise);
        promise.finally(() => operations.delete(promise)).catch(() => {});
        return promise;
    };

    const nameOf = (doc) => (doc.path ? basename(doc.path) : 'Untitled');
    const dirtyOf = (doc) => doc.savedContent !== null && doc.content !== doc.savedContent;
    const infoOf = (doc) => ({
        id: doc.id,
        path: doc.path,
        name: nameOf(doc),
        dirty: dirtyOf(doc),
    });
    const snapshot = () => ({
        ...infoOf(active),
        activeId: active.id,
        tabs: docs.map(infoOf),
    });

    function publishState() {
        setTitle(`${dirtyOf(active) ? '\u2022 ' : ''}${nameOf(active)} \u2014 Diagrammable`);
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
        if (restoring) return;
        const unsaved = docs.filter(dirtyOf);
        if (unsaved.length > 0) {
            await writeDraft(files.draft, { docs: unsaved }).catch(() => {});
        } else {
            await clearDraft(files.draft);
        }
    }

    async function showError(message) {
        await dialog.showMessageBox({ type: 'error', message, buttons: ['OK'] });
    }

    /** Makes `doc` the one in the editor. */
    function activate(doc) {
        active = doc;
        send(Channels.DOC_LOADED, { content: doc.content, ...snapshot() });
        publishState();
    }

    /** Adds a tab and shows it. */
    async function addTab(path, content, savedContent) {
        const doc = makeDoc(path, content, savedContent);
        docs.push(doc);
        activate(doc);
        await flushDraft();
        return doc;
    }

    /** Resolves true when the document's unsaved changes were saved or may be dropped. */
    async function confirmDiscard(doc) {
        if (!dirtyOf(doc)) return true;
        if (doc !== active) activate(doc);
        const { response } = await dialog.showMessageBox({
            type: 'warning',
            message: `Do you want to save the changes to ${nameOf(doc)}?`,
            detail: "Your changes will be lost if you don't save them.",
            buttons: ['Save', "Don't Save", 'Cancel'],
            defaultId: 0,
            cancelId: 2,
        });
        if (response === 2) return false;
        // Save the document being closed, not whichever tab is active by now.
        if (response === 0) return (await save(doc)).ok;
        return true;
    }

    async function writeTo(doc, path) {
        try {
            await writeFileAtomic(path, doc.content);
        } catch (error) {
            await showError(error instanceof FileError ? error.message : 'Save failed.');
            return { ok: false };
        }
        doc.path = path;
        doc.savedContent = doc.content;
        publishState();
        await flushDraft();
        await refreshRecent(() => addRecent(files.recent, path));
        return { ok: true, ...snapshot() };
    }

    async function saveAs(doc) {
        const result = await dialog.showSaveDialog({
            defaultPath: doc.path ?? deps.defaultName,
            filters: FILTERS,
        });
        if (result.canceled || !result.filePath) return { ok: false, canceled: true };
        const path = withDefaultExtension(result.filePath);
        // One file, one tab: two tabs sharing a path would overwrite each other's work.
        if (docs.some((d) => d !== doc && d.path === path)) {
            await showError(
                `${basename(path)} is already open in another tab. Close that tab first, or choose a different name.`
            );
            return { ok: false };
        }
        // The dialog only confirmed replacing the name the user typed, not the one we made from it.
        if (path !== result.filePath && (await pathExists(path))) {
            const { response } = await dialog.showMessageBox({
                type: 'question',
                message: `${basename(path)} already exists. Do you want to replace it?`,
                buttons: ['Replace', 'Cancel'],
                defaultId: 1,
                cancelId: 1,
            });
            if (response !== 0) return { ok: false, canceled: true };
        }
        return writeTo(doc, path);
    }

    async function save(doc) {
        return doc.path ? writeTo(doc, doc.path) : saveAs(doc);
    }

    /** Shows the tab that already has `path` open, if there is one. */
    function showOpen(path) {
        const existing = docs.find((d) => d.path === path);
        if (!existing) return false;
        if (existing !== active) activate(existing);
        return true;
    }

    /** Opens the file in a tab, or shows the tab it is already in. */
    const openPath = (path) => track(openPathNow(path));
    async function openPathNow(path) {
        if (isDefinitionImage(path)) {
            // The definition inside an exported image opens as a new, unsaved diagram.
            let definition;
            try {
                definition = await readDefinitionFromImage(path);
            } catch (error) {
                await showError(error instanceof FileError ? error.message : 'Open failed.');
                return { ok: false };
            }
            await addTab(null, definition, '');
            return { ok: true, ...snapshot() };
        }
        if (showOpen(path)) return { ok: true, ...snapshot() };
        let content;
        try {
            content = await readDiagramFile(path);
        } catch (error) {
            await refreshRecent(() => removeRecent(files.recent, path));
            await showError(error instanceof FileError ? error.message : 'Open failed.');
            return { ok: false };
        }
        // another open of the same file may have finished while this one was reading it
        if (showOpen(path)) return { ok: true, ...snapshot() };
        await addTab(path, content, content);
        await refreshRecent(() => addRecent(files.recent, path));
        return { ok: true, ...snapshot() };
    }

    async function closeTab(id = active.id) {
        const doc = docs.find((d) => d.id === id);
        if (!doc) return { ok: false };
        if (!(await confirmDiscard(doc))) return { ok: false, canceled: true };
        // another close request may have removed it while the prompt was open
        if (!docs.includes(doc)) return { ok: false };
        const index = docs.indexOf(doc);
        docs.splice(index, 1);
        if (docs.length === 0) {
            // closing the last tab leaves a fresh one
            const fresh = makeDoc(null, deps.newDocumentText(), deps.newDocumentText());
            docs.push(fresh);
            activate(fresh);
        } else if (doc === active) {
            activate(docs[Math.min(index, docs.length - 1)]);
        } else {
            publishState();
        }
        await flushDraft();
        return { ok: true, ...snapshot() };
    }

    /**
     * Starts a new unsaved diagram from the clipboard: an image exported from Diagrammable
     * (its embedded definition), or text, such as alt text copied from a document.
     */
    async function pasteDefinition() {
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
        await addTab(null, definition, '');
        return { ok: true, ...snapshot() };
    }

    async function restoreDraft() {
        const draft = await readDraft(files.draft);
        if (!draft) return { ok: false };
        restoring = true;
        try {
            for (const d of draft.docs) {
                let saved = '';
                if (d.path) saved = await readDiagramFile(d.path).catch(() => null);
                // if the original file is gone the draft becomes an unsaved new document
                const path = saved === null ? null : d.path;
                const existing = path && docs.find((x) => x.path === path);
                if (existing) {
                    existing.content = d.content;
                    activate(existing);
                } else {
                    await addTab(path, d.content, saved ?? '');
                }
            }
        } finally {
            restoring = false;
        }
        await flushDraft();
        return { ok: true, ...snapshot() };
    }

    function switchBy(step) {
        if (docs.length < 2) return { ok: true, ...snapshot() };
        const index = (docs.indexOf(active) + step + docs.length) % docs.length;
        activate(docs[index]);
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
        save: () => save(active),
        saveAs: () => saveAs(active),
        closeTab,
        nextTab: () => switchBy(1),
        previousTab: () => switchBy(-1),

        /** Shows another tab. Unknown ids are ignored. */
        switchTo(id) {
            const doc = docs.find((d) => d.id === id);
            if (!doc) return { ok: false };
            if (doc !== active) activate(doc);
            return { ok: true, ...snapshot() };
        },

        /**
         * The renderer reports what the editor holds for one tab. The first report for a tab is
         * its baseline. `id` says which tab the text belongs to, so a report that arrives after
         * the user has switched tabs cannot land in the wrong one; without an id (the very first
         * report, before the renderer knows its tab) it is the active tab's.
         */
        sync(content, id) {
            if (typeof content !== 'string') return;
            const doc = id == null ? active : docs.find((d) => d.id === id);
            if (!doc) return; // that tab was closed
            doc.content = content;
            if (doc.savedContent === null) doc.savedContent = content;
            publishState();
            scheduleDraft();
        },

        async newDocument() {
            await addTab(null, deps.newDocumentText(), deps.newDocumentText());
            return { ok: true, ...snapshot() };
        },

        async open() {
            const result = await dialog.showOpenDialog({
                properties: ['openFile'],
                filters: OPEN_FILTERS,
            });
            if (result.canceled || result.filePaths.length === 0) {
                return { ok: false, canceled: true };
            }
            return openPath(result.filePaths[0]);
        },

        /** Starts a new unsaved diagram from what is on the clipboard. */
        pasteDefinition: () => track(pasteDefinition()),

        /** Only paths from the app's own recent list can be opened this way. */
        async openRecent(path) {
            if (typeof path !== 'string' || !recent.includes(path)) return { ok: false };
            return openPath(path);
        },

        // ---- autosave recovery ----

        async getDraft() {
            const draft = await readDraft(files.draft);
            if (!draft) return null;
            const docsWithText = draft.docs.filter((d) => d.content.trim() !== '');
            if (docsWithText.length === 0) return null;
            return {
                savedAt: draft.savedAt,
                names: docsWithText.map((d) => (d.path ? basename(d.path) : 'Untitled')),
            };
        },

        /** Reopens every document that had unsaved changes, each as a tab with those changes. */
        restoreDraft: () => track(restoreDraft()),

        async discardDraft() {
            await clearDraft(files.draft);
            return { ok: true };
        },

        /** For the window close button and Quit. Resolves true when the window may close. */
        async confirmClose() {
            // Ask about every unsaved tab, including any that an open or paste still under way
            // adds, or that turns up while an earlier prompt is open.
            const asked = new Set();
            for (;;) {
                if (operations.size > 0) {
                    await Promise.allSettled([...operations]);
                    continue;
                }
                const doc = docs.find((d) => dirtyOf(d) && !asked.has(d));
                if (!doc) break;
                if (!(await confirmDiscard(doc))) return false;
                asked.add(doc);
            }
            clearTimeout(draftTimer);
            await clearDraft(files.draft);
            return true;
        },
    };
}
