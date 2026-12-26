export interface TabInfo {
    id: number;
    path: string | null;
    name: string;
    dirty: boolean;
}

export interface DocumentState extends TabInfo {
    /** Id of the tab being edited (the same as `id`). */
    activeId: number;
    /** Every open tab, in order. */
    tabs: TabInfo[];
}

export interface DocumentLoaded extends DocumentState {
    content: string;
}

/** `ok` is false when the user cancelled or the operation failed (the user was already told). */
export type DocumentResult = ({ ok: true } & DocumentState) | { ok: false; canceled?: boolean };

export interface DiagrammableApi {
    /** Opens an http(s) link in the user's browser. Resolves to false if the URL was refused. */
    openExternal(url: string): Promise<boolean>;
    /** Number of network requests the app has blocked this session. Should always be 0. */
    getBlockedRequestCount(): Promise<number>;

    exportImage: {
        /** Shows a save dialog (in the main process) and writes the file. */
        save(
            kind: 'png' | 'svg',
            data: Uint8Array,
            suggestedName: string
        ): Promise<{ ok: true; path: string; name: string } | { ok: false; canceled?: boolean }>;
    };
    clipboard: {
        /** Puts a PNG on the system clipboard as an image. */
        writeImage(png: Uint8Array): Promise<{ ok: boolean }>;
        writeText(text: string): Promise<{ ok: boolean }>;
    };

    document: {
        /** Opens a new tab with a fresh diagram. */
        new (): Promise<DocumentResult>;
        /** Native open dialog; also opens the definition inside an exported PNG or SVG. The file arrives through `onLoaded`. */
        open(): Promise<DocumentResult>;
        /** Opens a file from the recent list; any other path is refused. */
        openRecent(path: string): Promise<DocumentResult>;
        /**
         * Starts a new unsaved diagram from the clipboard: an image exported from Diagrammable
         * (its embedded definition) or text such as alt text. Tells the user if there is none.
         */
        pasteDefinition(): Promise<DocumentResult>;
        /** Shows another tab. */
        switchTab(id: number): Promise<DocumentResult>;
        /** Closes a tab, asking to save its unsaved changes first. */
        closeTab(id: number): Promise<DocumentResult>;
        /** Saves the text last passed to `sync`; asks for a name if the document has none. */
        save(): Promise<DocumentResult>;
        saveAs(): Promise<DocumentResult>;
        /**
         * Tells the main process what the editor holds for a tab (`id`, the tab the text was
         * loaded for). Call on every change. Without an id it means the active tab.
         */
        sync(content: string, id?: number | null): Promise<void>;
        getState(): Promise<DocumentState>;
        getRecent(): Promise<string[]>;
        /** An autosave draft left behind by a crash or forced quit, if there is one. */
        getDraft(): Promise<{ names: string[]; savedAt: number | null } | null>;
        restoreDraft(): Promise<DocumentResult>;
        discardDraft(): Promise<{ ok: true }>;
        /** Fires when a different document should be shown in the editor: a tab was opened, switched to or closed. */
        onLoaded(callback: (doc: DocumentLoaded) => void): () => void;
        onState(callback: (state: DocumentState) => void): () => void;
    };
}

declare global {
    interface Window {
        api: DiagrammableApi;
    }
}
