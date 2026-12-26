export interface DocumentState {
    /** Full path of the open file, or null for an unsaved new document. */
    path: string | null;
    /** File name, or "Untitled". */
    name: string;
    /** True when the editor text differs from what is on disk. */
    dirty: boolean;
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
        /** Asks to save unsaved changes first, then starts a new document. */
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
        /** Saves the text last passed to `sync`; asks for a name if the document has none. */
        save(): Promise<DocumentResult>;
        saveAs(): Promise<DocumentResult>;
        /** Tells the main process what the editor holds. Call on every change. */
        sync(content: string): Promise<void>;
        getState(): Promise<DocumentState>;
        getRecent(): Promise<string[]>;
        /** An autosave draft left behind by a crash or forced quit, if there is one. */
        getDraft(): Promise<{ name: string; savedAt: number | null } | null>;
        restoreDraft(): Promise<DocumentResult>;
        discardDraft(): Promise<{ ok: true }>;
        /** Fires when a file was opened, a new document started or a draft restored. */
        onLoaded(callback: (doc: DocumentLoaded) => void): () => void;
        onState(callback: (state: DocumentState) => void): () => void;
    };
}

declare global {
    interface Window {
        api: DiagrammableApi;
    }
}
