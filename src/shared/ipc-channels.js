// Channel names shared by the main process and the preload script.
// Keep this list short: every entry is part of the renderer's attack surface.
export const Channels = Object.freeze({
    OPEN_EXTERNAL: 'app:open-external',
    BLOCKED_REQUEST_COUNT: 'app:blocked-request-count',

    // Document operations. The renderer only ever names *what* to do; the main process picks
    // the file through a native dialog (or from its own recent list), so the renderer never
    // supplies an arbitrary path to read or write.
    DOC_NEW: 'document:new',
    DOC_OPEN: 'document:open',
    DOC_OPEN_RECENT: 'document:open-recent',
    DOC_SAVE: 'document:save',
    DOC_SAVE_AS: 'document:save-as',
    DOC_PASTE_DEFINITION: 'document:paste-definition',
    DOC_SWITCH_TAB: 'document:switch-tab',
    DOC_CLOSE_TAB: 'document:close-tab',
    DOC_SYNC: 'document:sync',
    DOC_GET_STATE: 'document:get-state',
    DOC_GET_RECENT: 'document:get-recent',
    DOC_GET_DRAFT: 'document:get-draft',
    DOC_RESTORE_DRAFT: 'document:restore-draft',
    DOC_DISCARD_DRAFT: 'document:discard-draft',

    // Export and clipboard. The renderer produces the bytes; the main process shows the save
    // dialog, writes the file and owns the clipboard.
    EXPORT_SAVE: 'export:save',
    CLIPBOARD_WRITE_IMAGE: 'clipboard:write-image',
    CLIPBOARD_WRITE_TEXT: 'clipboard:write-text',

    // Main to renderer pushes.
    DOC_LOADED: 'document:loaded',
    DOC_STATE: 'document:state',
});
