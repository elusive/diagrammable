import { contextBridge, ipcRenderer } from 'electron';
import { Channels } from '../shared/ipc-channels';

// Subscribes to a main-process push and returns the function that unsubscribes. The callback
// gets only the payload, never the IPC event.
const subscribe = (channel) => (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
};

// The whole surface the renderer can reach the main process through. Add entries here only
// with a matching handler (and argument validation) in the main process, and a typing in
// index.d.ts. Never expose `ipcRenderer` or any generic send/invoke function.
const api = Object.freeze({
    /** Opens an http(s) link in the user's browser. Resolves to false if the URL was refused. */
    openExternal: (url) => ipcRenderer.invoke(Channels.OPEN_EXTERNAL, String(url)),
    /** Number of network requests the app has blocked this session. Should always be 0. */
    getBlockedRequestCount: () => ipcRenderer.invoke(Channels.BLOCKED_REQUEST_COUNT),

    exportImage: Object.freeze({
        /** Shows a save dialog and writes the bytes. `kind` is 'png' or 'svg'. */
        save: (kind, data, name) => ipcRenderer.invoke(Channels.EXPORT_SAVE, { kind, data, name }),
    }),
    clipboard: Object.freeze({
        writeImage: (png) => ipcRenderer.invoke(Channels.CLIPBOARD_WRITE_IMAGE, png),
        writeText: (text) => ipcRenderer.invoke(Channels.CLIPBOARD_WRITE_TEXT, String(text)),
    }),

    document: Object.freeze({
        new: () => ipcRenderer.invoke(Channels.DOC_NEW),
        open: () => ipcRenderer.invoke(Channels.DOC_OPEN),
        openRecent: (path) => ipcRenderer.invoke(Channels.DOC_OPEN_RECENT, String(path)),
        pasteDefinition: () => ipcRenderer.invoke(Channels.DOC_PASTE_DEFINITION),
        switchTab: (id) => ipcRenderer.invoke(Channels.DOC_SWITCH_TAB, Number(id)),
        closeTab: (id) => ipcRenderer.invoke(Channels.DOC_CLOSE_TAB, Number(id)),
        save: () => ipcRenderer.invoke(Channels.DOC_SAVE),
        saveAs: () => ipcRenderer.invoke(Channels.DOC_SAVE_AS),
        sync: (content, id) =>
            ipcRenderer.invoke(Channels.DOC_SYNC, String(content), id == null ? null : Number(id)),
        getState: () => ipcRenderer.invoke(Channels.DOC_GET_STATE),
        getRecent: () => ipcRenderer.invoke(Channels.DOC_GET_RECENT),
        getDraft: () => ipcRenderer.invoke(Channels.DOC_GET_DRAFT),
        restoreDraft: () => ipcRenderer.invoke(Channels.DOC_RESTORE_DRAFT),
        discardDraft: () => ipcRenderer.invoke(Channels.DOC_DISCARD_DRAFT),
        onLoaded: subscribe(Channels.DOC_LOADED),
        onState: subscribe(Channels.DOC_STATE),
    }),
});

contextBridge.exposeInMainWorld('api', api);
